import {
  BadRequestException,
  ConflictException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  BillingCycle,
  InvoiceStatus,
  InvoiceType,
  PaymentMethod,
  StudentStatus,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import {
  AuthenticatedUser,
  RoleCode,
} from '../identity-access/constants/roles.enum';
import {
  BillingService,
  getMonthUtcBoundsForVn,
  isMonthCoveredByCycle,
} from './billing.service';

describe('BillingService (FR-15..17, FR-22, CR-01, UC-07, BR-02, BR-13, BR-14)', () => {
  let service: BillingService;
  let prisma: {
    branch: { findUnique: jest.Mock };
    tuitionPlan: {
      findMany: jest.Mock;
      findUnique: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
    };
    student: { findUnique: jest.Mock };
    studentSubscription: {
      findMany: jest.Mock;
      updateMany: jest.Mock;
      create: jest.Mock;
    };
    invoice: {
      findMany: jest.Mock;
      findFirst: jest.Mock;
      findUnique: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
    };
    payment: {
      findMany: jest.Mock;
      findUnique: jest.Mock;
      create: jest.Mock;
    };
    paymentAttempt: { create: jest.Mock };
    $transaction: jest.Mock;
  };
  let auditService: { log: jest.Mock };

  const adminActor: AuthenticatedUser = {
    userId: 'admin-1',
    email: 'admin@taekwondo.local',
    phone: null,
    fullName: 'Chủ CLB (Admin)',
    roles: [RoleCode.ADMIN],
    branchIds: [],
  };

  beforeEach(() => {
    prisma = {
      branch: { findUnique: jest.fn() },
      tuitionPlan: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      student: { findUnique: jest.fn() },
      studentSubscription: {
        findMany: jest.fn(),
        updateMany: jest.fn(),
        create: jest.fn(),
      },
      invoice: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      payment: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
      },
      paymentAttempt: { create: jest.fn() },
      $transaction: jest.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb(prisma),
      ),
    };
    auditService = {
      log: jest.fn().mockResolvedValue({ id: 'audit-1' }),
    };

    service = new BillingService(
      prisma as unknown as PrismaService,
      auditService as unknown as AuditService,
    );
  });

  it('AC-05.1 / BR-02 / BR-13: generates monthly invoices idempotently and skips existing period invoices', async () => {
    prisma.studentSubscription.findMany.mockResolvedValue([
      {
        studentId: 'st-1',
        student: {
          id: 'st-1',
          branchId: 'b-1',
          familyAccountId: null,
          studentCode: 'VS-001',
          fullName: 'Nguyễn Văn A',
        },
        tuitionPlan: {
          id: 'plan-1',
          code: 'MONTHLY_3S',
          name: 'Gói Tháng',
          billingCycle: BillingCycle.monthly,
          priceVnd: 500000n,
        },
      },
      {
        studentId: 'st-2',
        student: {
          id: 'st-2',
          branchId: 'b-1',
          familyAccountId: null,
          studentCode: 'VS-002',
          fullName: 'Trần Thị B',
        },
        tuitionPlan: {
          id: 'plan-1',
          code: 'MONTHLY_3S',
          name: 'Gói Tháng',
          billingCycle: BillingCycle.monthly,
          priceVnd: 500000n,
        },
      },
    ]);
    prisma.invoice.findMany.mockResolvedValue([
      { studentId: 'st-1', billingPeriod: '2026-12' },
    ]);
    prisma.invoice.create.mockResolvedValue({
      id: 'inv-2',
      invoiceCode: 'INV-202612-ABCD',
      studentId: 'st-2',
      finalAmountVnd: 500000n,
    });

    const res = await service.generateMonthlyInvoices(
      { billingPeriod: '2026-12' },
      adminActor,
      '127.0.0.1',
    );

    expect(res.createdCount).toBe(1);
    expect(res.skippedCount).toBe(1);
    expect(res.totalCreatedAmountVnd).toBe(500000);
    expect(prisma.invoice.create).toHaveBeenCalledTimes(1);
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'MONTHLY_INVOICES_GENERATED' }),
    );
  });

  it('BR-02: blocks duplicate recurring invoice creation with 409 INVOICE_ALREADY_EXISTS', async () => {
    prisma.student.findUnique.mockResolvedValue({
      id: 'st-1',
      branchId: 'b-1',
      familyAccountId: null,
      fullName: 'Nguyễn Văn A',
      status: StudentStatus.active,
    });
    prisma.invoice.findFirst.mockResolvedValue({
      id: 'inv-existing',
      invoiceCode: 'INV-202612-0001',
    });

    await expect(
      service.createInvoice(
        {
          studentId: 'st-1',
          invoiceType: InvoiceType.recurring,
          billingPeriod: '2026-12',
          subtotalVnd: 500000,
          discountVnd: 0,
          dueDate: '2026-12-10',
        },
        adminActor,
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('AC-07.2 / BR-14: rejects overpayment exceeding remaining balance with 422 OVERPAYMENT_NOT_ALLOWED', async () => {
    prisma.invoice.findUnique.mockResolvedValue({
      id: 'inv-1',
      invoiceCode: 'INV-202612-0001',
      finalAmountVnd: 500000n,
      status: InvoiceStatus.partial,
      payments: [{ amountVnd: 200000n }],
    });

    await expect(
      service.recordPayment(
        'inv-1',
        { amountVnd: 350000, method: PaymentMethod.cash },
        adminActor,
      ),
    ).rejects.toThrow(UnprocessableEntityException);

    expect(prisma.payment.create).not.toHaveBeenCalled();
  });

  it('FR-17 / BR-06: records partial then full payment, updates invoice status, and logs audit', async () => {
    prisma.invoice.findUnique.mockResolvedValue({
      id: 'inv-1',
      invoiceCode: 'INV-202612-0001',
      finalAmountVnd: 500000n,
      status: InvoiceStatus.partial,
      payments: [{ amountVnd: 200000n }],
    });
    prisma.payment.create.mockResolvedValue({
      id: 'pay-2',
      invoiceId: 'inv-1',
      amountVnd: 300000n,
      method: PaymentMethod.bank_transfer,
      providerTxId: 'CK-002',
      paidAt: new Date('2026-12-22T05:00:00.000Z'),
    });
    prisma.payment.findUnique.mockResolvedValue(null);
    prisma.paymentAttempt.create.mockResolvedValue({ id: 'att-1' });
    prisma.invoice.update.mockResolvedValue({
      id: 'inv-1',
      invoiceCode: 'INV-202612-0001',
      finalAmountVnd: 500000n,
      status: InvoiceStatus.paid,
    });

    const res = await service.recordPayment(
      'inv-1',
      {
        amountVnd: 300000,
        method: PaymentMethod.bank_transfer,
        providerTxId: 'CK-002',
      },
      adminActor,
      '127.0.0.1',
    );

    expect(res.invoice.status).toBe(InvoiceStatus.paid);
    expect(res.invoice.paidAmountVnd).toBe(500000n);
    expect(res.invoice.remainingAmountVnd).toBe(0n);
    expect(prisma.paymentAttempt.create).toHaveBeenCalled();
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'PAYMENT_RECORDED' }),
    );
  });

  it('AC-07.1 / FR-22 / CR-01: computes accurate monthly revenue, cash vs bank transfer breakdown, and outstanding debt', async () => {
    prisma.invoice.findMany.mockResolvedValue([
      {
        id: 'inv-1',
        invoiceCode: 'INV-202612-0001',
        subtotalVnd: 500000n,
        discountVnd: 0n,
        finalAmountVnd: 500000n,
        status: InvoiceStatus.paid,
        payments: [{ id: 'p1', amountVnd: 500000n, method: PaymentMethod.cash }],
      },
      {
        id: 'inv-2',
        invoiceCode: 'INV-202612-0002',
        subtotalVnd: 600000n,
        discountVnd: 100000n,
        finalAmountVnd: 500000n,
        status: InvoiceStatus.partial,
        payments: [
          { id: 'p2', amountVnd: 200000n, method: PaymentMethod.bank_transfer },
        ],
      },
    ]);
    prisma.payment.findMany.mockResolvedValue([
      { id: 'p1', amountVnd: 500000n, method: PaymentMethod.cash },
      { id: 'p2', amountVnd: 200000n, method: PaymentMethod.bank_transfer },
    ]);

    const summary = await service.getMonthlyAccountingSummary('2026-12');

    expect(summary.month).toBe('2026-12');
    expect(summary.periodSummary.totalBilledVnd).toBe(1000000n);
    expect(summary.periodSummary.totalDiscountVnd).toBe(100000n);
    expect(summary.periodSummary.collectedForPeriodVnd).toBe(700000n);
    expect(summary.periodSummary.outstandingVnd).toBe(300000n);
    expect(summary.periodSummary.collectionRatePercent).toBe(70);
    expect(summary.periodSummary.byMethod.cashVnd).toBe(500000n);
    expect(summary.periodSummary.byMethod.bankTransferVnd).toBe(200000n);
    expect(summary.periodSummary.invoiceCounts).toEqual({
      total: 2,
      paid: 1,
      partial: 1,
      unpaid: 0,
      overdue: 0,
    });
    expect(summary.cashFlowSummary.totalCollectedVnd).toBe(700000n);
  });

  it('rejects invalid month format with 400 INVALID_BILLING_PERIOD and computes UTC+7 month boundaries accurately', async () => {
    await expect(
      service.getMonthlyAccountingSummary('2026-13'),
    ).rejects.toThrow(BadRequestException);

    const bounds = getMonthUtcBoundsForVn('2026-12');
    expect(bounds.startUtc.toISOString()).toBe('2026-11-30T17:00:00.000Z');
    expect(bounds.endUtc.toISOString()).toBe('2026-12-31T17:00:00.000Z');
  });

  it('does not double-bill quarterly or yearly subscriptions within their active billing cycle', async () => {
    expect(isMonthCoveredByCycle('2027-01', '2026-12', BillingCycle.quarterly)).toBe(true);
    expect(isMonthCoveredByCycle('2027-02', '2026-12', BillingCycle.quarterly)).toBe(true);
    expect(isMonthCoveredByCycle('2027-03', '2026-12', BillingCycle.quarterly)).toBe(false);
    expect(isMonthCoveredByCycle('2027-11', '2026-12', BillingCycle.yearly)).toBe(true);
    expect(isMonthCoveredByCycle('2027-12', '2026-12', BillingCycle.yearly)).toBe(false);

    prisma.studentSubscription.findMany.mockResolvedValue([
      {
        studentId: 'st-q',
        endDate: null,
        student: {
          id: 'st-q',
          branchId: 'b-1',
          familyAccountId: null,
          studentCode: 'VS-Q1',
          fullName: 'Học viên Gói Quý',
        },
        tuitionPlan: {
          id: 'plan-q',
          code: 'QUARTERLY_3S',
          name: 'Gói Quý 3 Tháng',
          billingCycle: BillingCycle.quarterly,
          priceVnd: 1400000n,
        },
      },
    ]);
    prisma.invoice.findMany.mockResolvedValue([
      { studentId: 'st-q', billingPeriod: '2026-12' },
    ]);

    const res = await service.generateMonthlyInvoices(
      { billingPeriod: '2027-01' },
      adminActor,
    );

    expect(res.createdCount).toBe(0);
    expect(res.skippedCount).toBe(1);
    expect(prisma.invoice.create).not.toHaveBeenCalled();
  });

  it('blocks assigning a tuition plan from a different branch (BRANCH_MISMATCH)', async () => {
    prisma.student.findUnique.mockResolvedValue({
      id: 'st-1',
      fullName: 'Nguyễn Văn A',
      status: StudentStatus.active,
      branchId: 'branch-1',
    });
    prisma.tuitionPlan.findUnique.mockResolvedValue({
      id: 'plan-b2',
      branchId: 'branch-2',
      code: 'PLAN_B2',
      name: 'Gói CS2',
      priceVnd: 500000n,
      isActive: true,
    });

    await expect(
      service.assignSubscription(
        { studentId: 'st-1', tuitionPlanId: 'plan-b2' },
        adminActor,
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('GAP-02: allows multiple one_off invoices for the same student in the same month without recurring duplicate check', async () => {
    prisma.student.findUnique.mockResolvedValue({
      id: 'st-1',
      branchId: 'b-1',
      familyAccountId: null,
      fullName: 'Nguyễn Văn A',
      status: StudentStatus.active,
    });
    prisma.invoice.create.mockResolvedValue({
      id: 'inv-oneoff-2',
      invoiceCode: 'INV-202612-OO02',
      branchId: 'b-1',
      studentId: 'st-1',
      invoiceType: InvoiceType.one_off,
      billingPeriod: '2026-12',
      note: 'Phí thi lên đai vàng',
      subtotalVnd: 250000n,
      discountVnd: 0n,
      finalAmountVnd: 250000n,
      dueDate: new Date('2026-12-28T00:00:00.000Z'),
      status: InvoiceStatus.unpaid,
      payments: [],
    });

    const created = await service.createInvoice(
      {
        studentId: 'st-1',
        invoiceType: InvoiceType.one_off,
        billingPeriod: '2026-12',
        note: 'Phí thi lên đai vàng',
        subtotalVnd: 250000,
        dueDate: '2026-12-28',
      },
      adminActor,
    );

    expect(created.id).toBe('inv-oneoff-2');
    expect(prisma.invoice.findFirst).not.toHaveBeenCalled();
  });

  it('GAP-02: ignores voided recurring invoices when checking duplicates on createInvoice', async () => {
    prisma.student.findUnique.mockResolvedValue({
      id: 'st-1',
      branchId: 'b-1',
      familyAccountId: null,
      fullName: 'Nguyễn Văn A',
      status: StudentStatus.active,
    });
    prisma.invoice.findFirst.mockResolvedValue(null);
    prisma.invoice.create.mockResolvedValue({
      id: 'inv-reissued',
      invoiceCode: 'INV-202612-RE01',
      branchId: 'b-1',
      studentId: 'st-1',
      invoiceType: InvoiceType.recurring,
      billingPeriod: '2026-12',
      subtotalVnd: 500000n,
      discountVnd: 0n,
      finalAmountVnd: 500000n,
      dueDate: new Date('2026-12-28T00:00:00.000Z'),
      status: InvoiceStatus.unpaid,
      payments: [],
    });

    await service.createInvoice(
      {
        studentId: 'st-1',
        invoiceType: InvoiceType.recurring,
        billingPeriod: '2026-12',
        subtotalVnd: 500000,
        dueDate: '2026-12-28',
      },
      adminActor,
    );

    expect(prisma.invoice.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          studentId: 'st-1',
          invoiceType: InvoiceType.recurring,
          billingPeriod: '2026-12',
          status: { not: InvoiceStatus.void },
        }),
      }),
    );
  });
});
