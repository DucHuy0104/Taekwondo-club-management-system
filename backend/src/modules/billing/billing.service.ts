import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  BillingCycle,
  InvoiceStatus,
  InvoiceType,
  PaymentAttemptStatus,
  PaymentMethod,
  Prisma,
  RecordStatus,
  StudentStatus,
} from '@prisma/client';
import { randomBytes } from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import {
  AuthenticatedUser,
  RoleCode,
} from '../identity-access/constants/roles.enum';
import {
  AssignSubscriptionDto,
  BILLING_PERIOD_REGEX,
  CreateInvoiceDto,
  CreateTuitionPlanDto,
  GenerateMonthlyInvoicesDto,
  RecordPaymentDto,
  UpdateTuitionPlanDto,
} from './dto/billing.dto';

export interface ListInvoicesQuery {
  billingPeriod?: string;
  branchId?: string;
  status?: InvoiceStatus;
  studentId?: string;
}

export function getMonthUtcBoundsForVn(month: string): {
  startUtc: Date;
  endUtc: Date;
} {
  const [yearStr, monthStr] = month.split('-');
  const year = Number(yearStr);
  const monthIndex = Number(monthStr) - 1;
  // Asia/Ho_Chi_Minh is fixed UTC+7 (no DST):
  // 00:00:00+07:00 on day 1 == 17:00:00Z of previous day
  const startUtc = new Date(Date.UTC(year, monthIndex, 1, -7, 0, 0, 0));
  const endUtc = new Date(Date.UTC(year, monthIndex + 1, 1, -7, 0, 0, 0));
  return { startUtc, endUtc };
}

export function getCurrentVnMonth(now = new Date()): string {
  const vnTime = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  const year = vnTime.getUTCFullYear();
  const month = String(vnTime.getUTCMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function getDefaultDueDateForMonth(month: string): Date {
  const [yearStr, monthStr] = month.split('-');
  return new Date(`${yearStr}-${monthStr}-10T00:00:00.000Z`);
}

export function getTodayVnDateOnly(now = new Date()): Date {
  const vnTime = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  const year = vnTime.getUTCFullYear();
  const month = String(vnTime.getUTCMonth() + 1).padStart(2, '0');
  const day = String(vnTime.getUTCDate()).padStart(2, '0');
  return new Date(`${year}-${month}-${day}T00:00:00.000Z`);
}

export function getCycleDurationMonths(cycle: BillingCycle): number {
  if (cycle === BillingCycle.quarterly) return 3;
  if (cycle === BillingCycle.yearly) return 12;
  return 1;
}

export function getMonthDiff(targetMonth: string, earlierMonth: string): number {
  const [ty, tm] = targetMonth.split('-').map(Number);
  const [ey, em] = earlierMonth.split('-').map(Number);
  return (ty - ey) * 12 + (tm - em);
}

export function isMonthCoveredByCycle(
  targetMonth: string,
  billedMonth: string,
  cycle: BillingCycle,
): boolean {
  const diff = getMonthDiff(targetMonth, billedMonth);
  const duration = getCycleDurationMonths(cycle);
  return diff >= 0 && diff < duration;
}

@Injectable()
export class BillingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  // ==========================================
  // 1. Tuition Plans (FR-15)
  // ==========================================

  async listPlans(branchId?: string, activeOnly?: boolean) {
    const where: Prisma.TuitionPlanWhereInput = {};
    if (branchId) {
      where.branchId = branchId;
    }
    if (activeOnly) {
      where.isActive = true;
    }

    const items = await this.prisma.tuitionPlan.findMany({
      where,
      orderBy: [{ isActive: 'desc' }, { priceVnd: 'asc' }],
      include: {
        branch: { select: { id: true, code: true, name: true } },
      },
    });

    return { items };
  }

  async createPlan(
    dto: CreateTuitionPlanDto,
    actor: AuthenticatedUser,
    ipAddress?: string | null,
  ) {
    const branch = await this.prisma.branch.findUnique({
      where: { id: dto.branchId },
      select: { id: true, status: true },
    });
    if (!branch || branch.status !== RecordStatus.active) {
      throw new NotFoundException({
        code: 'BRANCH_NOT_FOUND',
        message: 'Chi nhánh không tồn tại hoặc đang ngừng hoạt động.',
        details: [],
      });
    }

    const normalizedCode = dto.code.trim().toUpperCase();
    const existing = await this.prisma.tuitionPlan.findUnique({
      where: { code: normalizedCode },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException({
        code: 'TUITION_PLAN_CODE_EXISTS',
        message: `Mã gói học "${normalizedCode}" đã tồn tại.`,
        details: [],
      });
    }

    const created = await this.prisma.tuitionPlan.create({
      data: {
        branchId: dto.branchId,
        code: normalizedCode,
        name: dto.name.trim(),
        billingCycle: dto.billingCycle,
        priceVnd: BigInt(dto.priceVnd),
        isActive: dto.isActive ?? true,
      },
      include: {
        branch: { select: { id: true, code: true, name: true } },
      },
    });

    await this.auditService.log({
      actorId: actor.userId,
      actorRole: actor.roles[0] ?? RoleCode.ADMIN,
      action: 'TUITION_PLAN_CREATED',
      entityType: 'tuition_plan',
      entityId: created.id,
      afterData: {
        code: created.code,
        name: created.name,
        billingCycle: created.billingCycle,
        priceVnd: Number(created.priceVnd),
      },
      ipAddress: ipAddress ?? null,
    });

    return created;
  }

  async updatePlan(
    id: string,
    dto: UpdateTuitionPlanDto,
    actor: AuthenticatedUser,
    ipAddress?: string | null,
  ) {
    const existing = await this.prisma.tuitionPlan.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException({
        code: 'TUITION_PLAN_NOT_FOUND',
        message: 'Không tìm thấy gói học.',
        details: [],
      });
    }

    const updated = await this.prisma.tuitionPlan.update({
      where: { id },
      data: {
        ...(dto.name ? { name: dto.name.trim() } : {}),
        ...(dto.priceVnd !== undefined ? { priceVnd: BigInt(dto.priceVnd) } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
      include: {
        branch: { select: { id: true, code: true, name: true } },
      },
    });

    await this.auditService.log({
      actorId: actor.userId,
      actorRole: actor.roles[0] ?? RoleCode.ADMIN,
      action: 'TUITION_PLAN_UPDATED',
      entityType: 'tuition_plan',
      entityId: id,
      beforeData: {
        name: existing.name,
        priceVnd: Number(existing.priceVnd),
        isActive: existing.isActive,
      },
      afterData: {
        name: updated.name,
        priceVnd: Number(updated.priceVnd),
        isActive: updated.isActive,
      },
      ipAddress: ipAddress ?? null,
    });

    return updated;
  }

  // ==========================================
  // 2. Student Subscriptions (FR-15)
  // ==========================================

  async listSubscriptions(branchId?: string, studentId?: string) {
    const where: Prisma.StudentSubscriptionWhereInput = {
      status: RecordStatus.active,
    };
    if (studentId) {
      where.studentId = studentId;
    }
    if (branchId) {
      where.student = { branchId };
    }

    const items = await this.prisma.studentSubscription.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        student: {
          select: {
            id: true,
            studentCode: true,
            fullName: true,
            status: true,
            branchId: true,
          },
        },
        tuitionPlan: {
          select: {
            id: true,
            code: true,
            name: true,
            billingCycle: true,
            priceVnd: true,
          },
        },
      },
    });

    return { items };
  }

  async assignSubscription(
    dto: AssignSubscriptionDto,
    actor: AuthenticatedUser,
    ipAddress?: string | null,
  ) {
    const [student, plan] = await Promise.all([
      this.prisma.student.findUnique({
        where: { id: dto.studentId },
        select: { id: true, fullName: true, status: true, branchId: true },
      }),
      this.prisma.tuitionPlan.findUnique({
        where: { id: dto.tuitionPlanId },
        select: {
          id: true,
          branchId: true,
          code: true,
          name: true,
          priceVnd: true,
          isActive: true,
        },
      }),
    ]);

    if (!student) {
      throw new NotFoundException({
        code: 'STUDENT_NOT_FOUND',
        message: 'Không tìm thấy hồ sơ võ sinh.',
        details: [],
      });
    }
    if (student.status === StudentStatus.archived) {
      throw new BadRequestException({
        code: 'STUDENT_ARCHIVED',
        message: 'Không thể gán gói học cho võ sinh đã lưu trữ (nghỉ học).',
        details: [],
      });
    }
    if (!plan || !plan.isActive) {
      throw new NotFoundException({
        code: 'TUITION_PLAN_NOT_FOUND',
        message: 'Gói học không tồn tại hoặc đang ngừng áp dụng.',
        details: [],
      });
    }
    if (plan.branchId !== student.branchId) {
      throw new BadRequestException({
        code: 'BRANCH_MISMATCH',
        message: 'Gói học và học viên không thuộc cùng một chi nhánh.',
        details: [],
      });
    }

    const startDate = dto.startDate ? new Date(dto.startDate) : new Date();
    const endDate = dto.endDate ? new Date(dto.endDate) : null;
    if (endDate && endDate < startDate) {
      throw new BadRequestException({
        code: 'INVALID_DATE_RANGE',
        message: 'Ngày kết thúc gói học phải sau hoặc bằng ngày bắt đầu.',
        details: [],
      });
    }

    const created = await this.prisma.$transaction(async (tx) => {
      await tx.studentSubscription.updateMany({
        where: { studentId: dto.studentId, status: RecordStatus.active },
        data: { status: RecordStatus.inactive },
      });

      return tx.studentSubscription.create({
        data: {
          studentId: dto.studentId,
          tuitionPlanId: dto.tuitionPlanId,
          startDate,
          endDate,
          status: RecordStatus.active,
        },
        include: {
          student: {
            select: {
              id: true,
              studentCode: true,
              fullName: true,
              status: true,
            },
          },
          tuitionPlan: {
            select: {
              id: true,
              code: true,
              name: true,
              billingCycle: true,
              priceVnd: true,
            },
          },
        },
      });
    });

    await this.auditService.log({
      actorId: actor.userId,
      actorRole: actor.roles[0] ?? RoleCode.ADMIN,
      action: 'SUBSCRIPTION_ASSIGNED',
      entityType: 'student_subscription',
      entityId: created.id,
      afterData: {
        studentId: dto.studentId,
        tuitionPlanId: dto.tuitionPlanId,
        planCode: plan.code,
        priceVnd: Number(plan.priceVnd),
      },
      ipAddress: ipAddress ?? null,
    });

    return created;
  }

  // ==========================================
  // 3. Invoices & Monthly Batch Generation (FR-16, BR-02, BR-13, BR-14)
  // ==========================================

  async listInvoices(actor: AuthenticatedUser, query: ListInvoicesQuery) {
    await this.syncOverdueInvoices(query.branchId);

    const where: Prisma.InvoiceWhereInput = {};

    if (query.billingPeriod) {
      this.assertValidMonth(query.billingPeriod);
      where.billingPeriod = query.billingPeriod;
    }
    if (query.status) {
      where.status = query.status;
    }
    if (query.studentId) {
      where.studentId = query.studentId;
    }

    if (actor.roles.includes(RoleCode.ADMIN)) {
      if (query.branchId) {
        where.branchId = query.branchId;
      }
    } else if (actor.roles.includes(RoleCode.PARENT)) {
      where.student = { familyAccount: { userId: actor.userId } };
    } else if (actor.roles.includes(RoleCode.STUDENT)) {
      where.student = { userId: actor.userId };
    } else {
      throw new ForbiddenException({
        code: 'INSUFFICIENT_PERMISSION',
        message: 'Bạn không có quyền xem danh sách hóa đơn.',
        details: [],
      });
    }

    const invoices = await this.prisma.invoice.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }],
      include: {
        branch: { select: { id: true, code: true, name: true } },
        student: {
          select: {
            id: true,
            studentCode: true,
            fullName: true,
            status: true,
          },
        },
        payments: {
          orderBy: { paidAt: 'desc' },
          select: {
            id: true,
            amountVnd: true,
            method: true,
            providerTxId: true,
            paidAt: true,
          },
        },
      },
    });

    return {
      items: invoices.map((inv) => this.serializeInvoiceWithBalances(inv)),
    };
  }

  async createInvoice(
    dto: CreateInvoiceDto,
    actor: AuthenticatedUser,
    ipAddress?: string | null,
  ) {
    const discount = dto.discountVnd ?? 0;
    if (discount > dto.subtotalVnd) {
      throw new UnprocessableEntityException({
        code: 'INVALID_DISCOUNT',
        message: 'Số tiền miễn giảm không được lớn hơn học phí gốc.',
        details: [],
      });
    }

    const student = await this.prisma.student.findUnique({
      where: { id: dto.studentId },
      select: {
        id: true,
        branchId: true,
        familyAccountId: true,
        fullName: true,
        status: true,
      },
    });
    if (!student) {
      throw new NotFoundException({
        code: 'STUDENT_NOT_FOUND',
        message: 'Không tìm thấy hồ sơ võ sinh.',
        details: [],
      });
    }
    if (student.status === StudentStatus.archived) {
      throw new BadRequestException({
        code: 'STUDENT_ARCHIVED',
        message: 'Không thể tạo hóa đơn cho võ sinh đã lưu trữ (nghỉ học).',
        details: [],
      });
    }

    // BR-02 / GAP-02: idempotent recurring invoice per (studentId, billingPeriod), ignoring voided invoices
    if (dto.invoiceType === InvoiceType.recurring) {
      const duplicate = await this.prisma.invoice.findFirst({
        where: {
          studentId: dto.studentId,
          invoiceType: InvoiceType.recurring,
          billingPeriod: dto.billingPeriod,
          status: { not: InvoiceStatus.void },
        },
        select: { id: true, invoiceCode: true },
      });
      if (duplicate) {
        throw new ConflictException({
          code: 'INVOICE_ALREADY_EXISTS',
          message: `Võ sinh đã có hóa đơn định kỳ cho tháng ${dto.billingPeriod} (${duplicate.invoiceCode}).`,
          details: [],
        });
      }
    }

    const finalAmount = dto.subtotalVnd - discount;
    const dueDate = new Date(dto.dueDate);
    const todayVn = getTodayVnDateOnly();
    const initialStatus =
      finalAmount === 0
        ? InvoiceStatus.paid
        : dueDate < todayVn
          ? InvoiceStatus.overdue
          : InvoiceStatus.unpaid;
    const invoiceCode = this.generateInvoiceCode(dto.billingPeriod);

    const created = await this.prisma.invoice.create({
      data: {
        invoiceCode,
        branchId: student.branchId,
        studentId: student.id,
        familyAccountId: student.familyAccountId,
        invoiceType: dto.invoiceType,
        billingPeriod: dto.billingPeriod,
        note: dto.note?.trim() || null,
        subtotalVnd: BigInt(dto.subtotalVnd),
        discountVnd: BigInt(discount),
        finalAmountVnd: BigInt(finalAmount),
        dueDate,
        status: initialStatus,
      },
      include: {
        branch: { select: { id: true, code: true, name: true } },
        student: {
          select: {
            id: true,
            studentCode: true,
            fullName: true,
            status: true,
          },
        },
        payments: {
          select: {
            id: true,
            amountVnd: true,
            method: true,
            providerTxId: true,
            paidAt: true,
          },
        },
      },
    });

    await this.auditService.log({
      actorId: actor.userId,
      actorRole: actor.roles[0] ?? RoleCode.ADMIN,
      action: 'INVOICE_CREATED',
      entityType: 'invoice',
      entityId: created.id,
      afterData: {
        invoiceCode: created.invoiceCode,
        studentId: created.studentId,
        billingPeriod: created.billingPeriod,
        finalAmountVnd: Number(created.finalAmountVnd),
      },
      ipAddress: ipAddress ?? null,
    });

    return this.serializeInvoiceWithBalances(created);
  }

  // BR-02 & BR-13: Idempotent batch generation for active students (skips on_hold / archived)
  async generateMonthlyInvoices(
    dto: GenerateMonthlyInvoicesDto,
    actor: AuthenticatedUser,
    ipAddress?: string | null,
  ) {
    this.assertValidMonth(dto.billingPeriod);
    const dueDate = dto.dueDate
      ? new Date(dto.dueDate)
      : getDefaultDueDateForMonth(dto.billingPeriod);

    const subscriptions = await this.prisma.studentSubscription.findMany({
      where: {
        status: RecordStatus.active,
        student: {
          status: StudentStatus.active,
          ...(dto.branchId ? { branchId: dto.branchId } : {}),
        },
      },
      include: {
        student: {
          select: {
            id: true,
            branchId: true,
            familyAccountId: true,
            studentCode: true,
            fullName: true,
          },
        },
        tuitionPlan: {
          select: {
            id: true,
            code: true,
            name: true,
            billingCycle: true,
            priceVnd: true,
          },
        },
      },
    });

    const studentIds = subscriptions.map((s) => s.studentId);
    const existingInvoices =
      studentIds.length > 0
        ? await this.prisma.invoice.findMany({
            where: {
              invoiceType: InvoiceType.recurring,
              status: { not: InvoiceStatus.void },
              billingPeriod: { not: null },
              studentId: { in: studentIds },
            },
            select: { studentId: true, billingPeriod: true },
          })
        : [];

    const billedMonthsByStudent = new Map<string, string[]>();
    for (const inv of existingInvoices) {
      if (!inv.billingPeriod) continue;
      const list = billedMonthsByStudent.get(inv.studentId) ?? [];
      list.push(inv.billingPeriod);
      billedMonthsByStudent.set(inv.studentId, list);
    }

    const periodStartDate = new Date(`${dto.billingPeriod}-01T00:00:00.000Z`);
    const todayVn = getTodayVnDateOnly();
    const createdInvoices: Array<{
      id: string;
      invoiceCode: string;
      studentId: string;
      finalAmountVnd: bigint;
    }> = [];
    let skippedCount = 0;
    let totalCreatedAmount = 0n;

    for (const sub of subscriptions) {
      if (sub.endDate && periodStartDate > sub.endDate) {
        skippedCount += 1;
        continue;
      }

      const prevMonths = billedMonthsByStudent.get(sub.studentId) ?? [];
      const alreadyCovered = prevMonths.some((prev) =>
        isMonthCoveredByCycle(
          dto.billingPeriod,
          prev,
          sub.tuitionPlan.billingCycle,
        ),
      );
      if (alreadyCovered) {
        skippedCount += 1;
        continue;
      }

      const amount = sub.tuitionPlan.priceVnd;
      const invoiceCode = this.generateInvoiceCode(dto.billingPeriod);
      const initialStatus =
        amount === 0n
          ? InvoiceStatus.paid
          : dueDate < todayVn
            ? InvoiceStatus.overdue
            : InvoiceStatus.unpaid;

      const created = await this.prisma.invoice.create({
        data: {
          invoiceCode,
          branchId: sub.student.branchId,
          studentId: sub.studentId,
          familyAccountId: sub.student.familyAccountId,
          invoiceType: InvoiceType.recurring,
          billingPeriod: dto.billingPeriod,
          note: sub.tuitionPlan.name,
          subtotalVnd: amount,
          discountVnd: 0n,
          finalAmountVnd: amount,
          dueDate,
          status: initialStatus,
        },
        select: {
          id: true,
          invoiceCode: true,
          studentId: true,
          finalAmountVnd: true,
        },
      });

      prevMonths.push(dto.billingPeriod);
      billedMonthsByStudent.set(sub.studentId, prevMonths);
      createdInvoices.push(created);
      totalCreatedAmount += amount;
    }

    await this.auditService.log({
      actorId: actor.userId,
      actorRole: actor.roles[0] ?? RoleCode.ADMIN,
      action: 'MONTHLY_INVOICES_GENERATED',
      entityType: 'invoice_batch',
      entityId: dto.billingPeriod,
      afterData: {
        billingPeriod: dto.billingPeriod,
        branchId: dto.branchId ?? null,
        createdCount: createdInvoices.length,
        skippedCount,
        totalCreatedAmountVnd: Number(totalCreatedAmount),
      },
      ipAddress: ipAddress ?? null,
    });

    return {
      billingPeriod: dto.billingPeriod,
      createdCount: createdInvoices.length,
      skippedCount,
      totalCreatedAmountVnd: Number(totalCreatedAmount),
      message:
        createdInvoices.length > 0
          ? `Đã phát hành ${createdInvoices.length} hóa đơn học phí tháng ${dto.billingPeriod} (bỏ qua ${skippedCount} võ sinh đã có hóa đơn).`
          : `Không có hóa đơn mới cần phát hành cho tháng ${dto.billingPeriod} (đã bỏ qua ${skippedCount} võ sinh đã có hóa đơn).`,
    };
  }

  async voidInvoice(
    invoiceId: string,
    actor: AuthenticatedUser,
    ipAddress?: string | null,
  ) {
    const invoice = await this.prisma.invoice.findUnique({
      where: { id: invoiceId },
      include: { payments: { select: { amountVnd: true } } },
    });
    if (!invoice) {
      throw new NotFoundException({
        code: 'INVOICE_NOT_FOUND',
        message: 'Không tìm thấy hóa đơn.',
        details: [],
      });
    }
    if (invoice.status === InvoiceStatus.void) {
      throw new BadRequestException({
        code: 'INVOICE_ALREADY_VOID',
        message: 'Hóa đơn này đã bị hủy trước đó.',
        details: [],
      });
    }

    const totalPaid = invoice.payments.reduce((sum, p) => sum + p.amountVnd, 0n);
    if (totalPaid > 0n) {
      throw new UnprocessableEntityException({
        code: 'CANNOT_VOID_PAID_INVOICE',
        message: 'Không thể hủy hóa đơn đã ghi nhận thanh toán.',
        details: [],
      });
    }

    const updated = await this.prisma.invoice.update({
      where: { id: invoiceId },
      data: { status: InvoiceStatus.void },
    });

    await this.auditService.log({
      actorId: actor.userId,
      actorRole: actor.roles[0] ?? RoleCode.ADMIN,
      action: 'INVOICE_VOIDED',
      entityType: 'invoice',
      entityId: invoiceId,
      beforeData: { status: invoice.status },
      afterData: { status: updated.status },
      ipAddress: ipAddress ?? null,
    });

    return {
      id: updated.id,
      invoiceCode: updated.invoiceCode,
      status: updated.status,
      message: 'Đã hủy hóa đơn thành công.',
    };
  }

  // ==========================================
  // 4. Record Payment (FR-17, BR-06, BR-14)
  // ==========================================

  async recordPayment(
    invoiceId: string,
    dto: RecordPaymentDto,
    actor: AuthenticatedUser,
    ipAddress?: string | null,
  ) {
    const amountBigInt = BigInt(dto.amountVnd);
    if (amountBigInt <= 0n) {
      throw new UnprocessableEntityException({
        code: 'INVALID_PAYMENT_AMOUNT',
        message: 'Số tiền thanh toán phải lớn hơn 0.',
        details: [],
      });
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const invoice = await tx.invoice.findUnique({
        where: { id: invoiceId },
        include: {
          payments: { select: { amountVnd: true } },
        },
      });

      if (!invoice) {
        throw new NotFoundException({
          code: 'INVOICE_NOT_FOUND',
          message: 'Không tìm thấy hóa đơn.',
          details: [],
        });
      }
      if (invoice.status === InvoiceStatus.void) {
        throw new BadRequestException({
          code: 'INVOICE_VOID',
          message: 'Không thể ghi nhận thanh toán cho hóa đơn đã hủy.',
          details: [],
        });
      }

      const alreadyPaid = invoice.payments.reduce((sum, p) => sum + p.amountVnd, 0n);
      const remaining = invoice.finalAmountVnd - alreadyPaid;

      // BR-14: prevent overpayment
      if (amountBigInt > remaining) {
        throw new UnprocessableEntityException({
          code: 'OVERPAYMENT_NOT_ALLOWED',
          message: `Số tiền thu (${Number(amountBigInt).toLocaleString('vi-VN')} ₫) vượt quá số tiền còn nợ của hóa đơn (${Number(remaining).toLocaleString('vi-VN')} ₫).`,
          details: [{ remainingAmountVnd: Number(remaining) }],
        });
      }

      const txRef = dto.providerTxId?.trim() || null;
      if (txRef) {
        const dupTx = await tx.payment.findUnique({
          where: { providerTxId: txRef },
          select: { id: true },
        });
        if (dupTx) {
          throw new ConflictException({
            code: 'DUPLICATE_PAYMENT_REFERENCE',
            message: `Mã giao dịch / phiếu thu "${txRef}" đã được ghi nhận trước đó.`,
            details: [],
          });
        }
      }

      const paidAt = dto.paidAt ? new Date(dto.paidAt) : new Date();
      const payment = await tx.payment.create({
        data: {
          invoiceId,
          amountVnd: amountBigInt,
          method: dto.method,
          providerTxId: txRef,
          paidAt,
          recordedByUserId: actor.userId,
        },
      });

      // Append-only attempt log (BR-06)
      await tx.paymentAttempt.create({
        data: {
          invoiceId,
          provider: dto.method,
          providerTxId: txRef,
          status: PaymentAttemptStatus.succeeded,
          rawPayloadMasked: {
            source: 'admin_manual_record',
            amountVnd: dto.amountVnd,
          },
        },
      });

      const nextPaidTotal = alreadyPaid + amountBigInt;
      const todayVn = getTodayVnDateOnly();
      const nextStatus =
        nextPaidTotal >= invoice.finalAmountVnd
          ? InvoiceStatus.paid
          : invoice.dueDate < todayVn
            ? InvoiceStatus.overdue
            : InvoiceStatus.partial;

      const updatedInvoice = await tx.invoice.update({
        where: { id: invoiceId },
        data: { status: nextStatus },
      });

      return {
        previousStatus: invoice.status,
        payment,
        updatedInvoice,
        paidAmountVnd: nextPaidTotal,
        remainingAmountVnd: invoice.finalAmountVnd - nextPaidTotal,
      };
    });

    await this.auditService.log({
      actorId: actor.userId,
      actorRole: actor.roles[0] ?? RoleCode.ADMIN,
      action: 'PAYMENT_RECORDED',
      entityType: 'payment',
      entityId: result.payment.id,
      beforeData: {
        invoiceId,
        invoiceStatus: result.previousStatus,
      },
      afterData: {
        invoiceId,
        invoiceStatus: result.updatedInvoice.status,
        amountVnd: Number(result.payment.amountVnd),
        method: result.payment.method,
      },
      ipAddress: ipAddress ?? null,
    });

    return {
      payment: result.payment,
      invoice: {
        id: result.updatedInvoice.id,
        invoiceCode: result.updatedInvoice.invoiceCode,
        status: result.updatedInvoice.status,
        finalAmountVnd: result.updatedInvoice.finalAmountVnd,
        paidAmountVnd: result.paidAmountVnd,
        remainingAmountVnd: result.remainingAmountVnd,
      },
      message: 'Đã ghi nhận thanh toán và cập nhật công nợ thành công.',
    };
  }

  // ==========================================
  // 5. Integrated Monthly Accounting Summary (FR-22, CR-01, UC-07)
  // ==========================================

  async getMonthlyAccountingSummary(month?: string, branchId?: string) {
    const targetMonth = month?.trim() || getCurrentVnMonth();
    this.assertValidMonth(targetMonth);

    await this.syncOverdueInvoices(branchId);

    const { startUtc, endUtc } = getMonthUtcBoundsForVn(targetMonth);

    const [periodInvoices, monthPayments] = await Promise.all([
      this.prisma.invoice.findMany({
        where: {
          billingPeriod: targetMonth,
          status: { not: InvoiceStatus.void },
          ...(branchId ? { branchId } : {}),
        },
        orderBy: [{ status: 'asc' }, { dueDate: 'asc' }],
        include: {
          branch: { select: { id: true, code: true, name: true } },
          student: {
            select: {
              id: true,
              studentCode: true,
              fullName: true,
              status: true,
            },
          },
          payments: {
            orderBy: { paidAt: 'desc' },
            select: {
              id: true,
              amountVnd: true,
              method: true,
              providerTxId: true,
              paidAt: true,
            },
          },
        },
      }),
      this.prisma.payment.findMany({
        where: {
          paidAt: { gte: startUtc, lt: endUtc },
          invoice: {
            status: { not: InvoiceStatus.void },
            ...(branchId ? { branchId } : {}),
          },
        },
        orderBy: { paidAt: 'desc' },
        include: {
          invoice: {
            select: {
              id: true,
              invoiceCode: true,
              billingPeriod: true,
              branch: { select: { id: true, code: true, name: true } },
              student: {
                select: { id: true, studentCode: true, fullName: true },
              },
            },
          },
          recordedBy: {
            select: { id: true, fullName: true },
          },
        },
      }),
    ]);

    let totalSubtotal = 0n;
    let totalDiscount = 0n;
    let totalBilled = 0n;
    let collectedForPeriod = 0n;
    let outstanding = 0n;

    const invoiceCounts = {
      total: periodInvoices.length,
      paid: 0,
      partial: 0,
      unpaid: 0,
      overdue: 0,
    };

    const periodByMethod = {
      cashVnd: 0n,
      bankTransferVnd: 0n,
      vnpayQrVnd: 0n,
      momoVnd: 0n,
    };

    const serializedInvoices = periodInvoices.map((inv) => {
      const serialized = this.serializeInvoiceWithBalances(inv);
      totalSubtotal += inv.subtotalVnd;
      totalDiscount += inv.discountVnd;
      totalBilled += inv.finalAmountVnd;
      collectedForPeriod += serialized.paidAmountVnd;
      outstanding += serialized.remainingAmountVnd;

      if (inv.status === InvoiceStatus.paid) invoiceCounts.paid += 1;
      else if (inv.status === InvoiceStatus.partial) invoiceCounts.partial += 1;
      else if (inv.status === InvoiceStatus.overdue) invoiceCounts.overdue += 1;
      else if (inv.status === InvoiceStatus.unpaid) invoiceCounts.unpaid += 1;

      for (const p of inv.payments) {
        this.accumulateByMethod(periodByMethod, p.method, p.amountVnd);
      }

      return serialized;
    });

    let cashFlowTotal = 0n;
    const cashFlowByMethod = {
      cashVnd: 0n,
      bankTransferVnd: 0n,
      vnpayQrVnd: 0n,
      momoVnd: 0n,
    };

    for (const p of monthPayments) {
      cashFlowTotal += p.amountVnd;
      this.accumulateByMethod(cashFlowByMethod, p.method, p.amountVnd);
    }

    const collectionRatePercent =
      totalBilled > 0n
        ? Math.round((Number(collectedForPeriod) / Number(totalBilled)) * 1000) /
          10
        : 0;

    return {
      month: targetMonth,
      branchId: branchId ?? null,
      periodSummary: {
        totalSubtotalVnd: totalSubtotal,
        totalDiscountVnd: totalDiscount,
        totalBilledVnd: totalBilled,
        collectedForPeriodVnd: collectedForPeriod,
        outstandingVnd: outstanding,
        collectionRatePercent,
        invoiceCounts,
        byMethod: periodByMethod,
      },
      cashFlowSummary: {
        totalCollectedVnd: cashFlowTotal,
        paymentCount: monthPayments.length,
        byMethod: cashFlowByMethod,
      },
      invoices: serializedInvoices,
      payments: monthPayments,
    };
  }

  private accumulateByMethod(
    bucket: {
      cashVnd: bigint;
      bankTransferVnd: bigint;
      vnpayQrVnd: bigint;
      momoVnd: bigint;
    },
    method: PaymentMethod,
    amount: bigint,
  ) {
    if (method === PaymentMethod.cash) bucket.cashVnd += amount;
    else if (method === PaymentMethod.bank_transfer)
      bucket.bankTransferVnd += amount;
    else if (method === PaymentMethod.vnpay_qr) bucket.vnpayQrVnd += amount;
    else if (method === PaymentMethod.momo) bucket.momoVnd += amount;
  }

  private serializeInvoiceWithBalances<
    T extends {
      finalAmountVnd: bigint;
      payments: Array<{ amountVnd: bigint }>;
    },
  >(invoice: T) {
    const paidAmountVnd = invoice.payments.reduce(
      (sum, p) => sum + p.amountVnd,
      0n,
    );
    const remainingAmountVnd =
      invoice.finalAmountVnd > paidAmountVnd
        ? invoice.finalAmountVnd - paidAmountVnd
        : 0n;

    return {
      ...invoice,
      paidAmountVnd,
      remainingAmountVnd,
    };
  }

  private async syncOverdueInvoices(branchId?: string) {
    const todayVn = getTodayVnDateOnly();
    await this.prisma.invoice.updateMany({
      where: {
        status: { in: [InvoiceStatus.unpaid, InvoiceStatus.partial] },
        dueDate: { lt: todayVn },
        ...(branchId ? { branchId } : {}),
      },
      data: { status: InvoiceStatus.overdue },
    });
  }

  private assertValidMonth(month: string) {
    if (!BILLING_PERIOD_REGEX.test(month)) {
      throw new BadRequestException({
        code: 'INVALID_BILLING_PERIOD',
        message: 'Kỳ tháng phải đúng định dạng YYYY-MM (ví dụ 2026-12).',
        details: [],
      });
    }
  }

  private generateInvoiceCode(billingPeriod: string): string {
    const compact = billingPeriod.replace('-', '');
    const suffix = randomBytes(2).toString('hex').toUpperCase();
    return `INV-${compact}-${suffix}`;
  }
}
