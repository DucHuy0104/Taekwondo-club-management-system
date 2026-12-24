import {
  BadRequestException,
  HttpException,
  HttpStatus,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  BillingCycle,
  ClassStatus,
  Gender,
  RecordStatus,
  StudentStatus,
} from '@prisma/client';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { PublicRegistrationDto } from './dto/public-registration.dto';
import { PublicRegistrationRateLimiterService } from './public-registration-rate-limiter.service';
import { PublicService } from './public.service';

describe('PublicService (FR-07)', () => {
  let service: PublicService;
  let rateLimiter: PublicRegistrationRateLimiterService;
  let prisma: {
    systemSetting: { findFirst: jest.Mock };
    branch: { findMany: jest.Mock; findUnique: jest.Mock };
    trainingClass: { findMany: jest.Mock; findUnique: jest.Mock };
    tuitionPlan: { findMany: jest.Mock };
    beltRank: { findUnique: jest.Mock };
    student: { create: jest.Mock };
  };
  let auditService: { log: jest.Mock };

  const BRANCH_1 = '11111111-1111-4111-8111-111111111111';
  const CLASS_1 = '22222222-2222-4222-8222-222222222222';

  beforeEach(() => {
    prisma = {
      systemSetting: {
        findFirst: jest.fn().mockResolvedValue({ value: '16' }),
      },
      branch: {
        findMany: jest.fn().mockResolvedValue([]),
        findUnique: jest.fn().mockResolvedValue({
          id: BRANCH_1,
          status: RecordStatus.active,
        }),
      },
      trainingClass: {
        findMany: jest.fn().mockResolvedValue([]),
        findUnique: jest.fn().mockResolvedValue({
          id: CLASS_1,
          code: 'CLS-TN-01',
          name: 'Lớp Thiếu Nhi Cơ Bản',
          branchId: BRANCH_1,
          status: ClassStatus.open,
        }),
      },
      tuitionPlan: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      beltRank: {
        findUnique: jest.fn().mockResolvedValue({ id: 'belt-white' }),
      },
      student: {
        create: jest.fn(),
      },
    };
    auditService = {
      log: jest.fn().mockResolvedValue({ id: 'audit-1' }),
    };
    rateLimiter = new PublicRegistrationRateLimiterService();

    service = new PublicService(
      prisma as unknown as PrismaService,
      auditService as unknown as AuditService,
      rateLimiter,
    );
  });

  it('getCatalog returns public branches, classes, tuition plans without PII or student counts', async () => {
    prisma.branch.findMany.mockResolvedValue([
      { id: BRANCH_1, code: 'CN-01', name: 'Cơ sở 1', address: 'Quận 1' },
    ]);
    prisma.trainingClass.findMany.mockResolvedValue([
      {
        id: CLASS_1,
        code: 'CLS-TN-01',
        name: 'Thiếu Nhi',
        targetGroup: '6-11 tuổi',
        colorHex: '#2563EB',
        branchId: BRANCH_1,
        schedules: [
          { dayOfWeek: 2, startTime: '17:30', endTime: '19:00', roomName: 'A1' },
        ],
      },
    ]);
    prisma.tuitionPlan.findMany.mockResolvedValue([
      {
        id: 'plan-1',
        code: 'MONTHLY_3S',
        name: 'Gói Tháng',
        billingCycle: BillingCycle.monthly,
        priceVnd: BigInt(500000),
        branchId: BRANCH_1,
      },
    ]);

    const catalog = await service.getCatalog();

    expect(catalog.minIndependentStudentAge).toBe(16);
    expect(catalog.branches).toHaveLength(1);
    expect(catalog.classes[0]).not.toHaveProperty('enrollments');
    expect(catalog.classes[0]).not.toHaveProperty('maxCapacity');
    expect(catalog.tuitionPlans[0].priceVnd).toBe(500000);
  });

  it('requires guardianName and guardianPhone when applicant is under minIndependentStudentAge (422 GUARDIAN_INFO_REQUIRED)', async () => {
    const childDob = new Date();
    childDob.setUTCFullYear(childDob.getUTCFullYear() - 9);

    try {
      await service.submitRegistration(
        {
          branchId: BRANCH_1,
          registrationType: 'trial',
          fullName: 'Bé Minh Khôi',
          dateOfBirth: childDob.toISOString().slice(0, 10),
          gender: Gender.male,
          phone: '0901112222',
        },
        '10.0.0.1',
      );
      fail('Expected UnprocessableEntityException');
    } catch (err) {
      expect(err).toBeInstanceOf(UnprocessableEntityException);
      expect((err as UnprocessableEntityException).getResponse()).toEqual(
        expect.objectContaining({ code: 'GUARDIAN_INFO_REQUIRED' }),
      );
    }
    expect(prisma.student.create).not.toHaveBeenCalled();
  });

  it('rejects future date of birth (422), inactive branch (404), and invalid desiredClassId (400)', async () => {
    await expect(
      service.submitRegistration(
        {
          branchId: BRANCH_1,
          registrationType: 'enroll',
          fullName: 'Tương Lai',
          dateOfBirth: '2099-01-01',
          gender: Gender.male,
          phone: '0901112222',
        },
        '10.0.0.2',
      ),
    ).rejects.toThrow(UnprocessableEntityException);

    prisma.branch.findUnique.mockResolvedValueOnce(null);
    await expect(
      service.submitRegistration(
        {
          branchId: BRANCH_1,
          registrationType: 'enroll',
          fullName: 'Nguyễn An',
          dateOfBirth: '2000-01-01',
          gender: Gender.male,
          phone: '0901112222',
        },
        '10.0.0.2',
      ),
    ).rejects.toThrow(NotFoundException);

    prisma.trainingClass.findUnique.mockResolvedValueOnce({
      id: CLASS_1,
      branchId: 'other-branch',
      status: ClassStatus.open,
    });
    await expect(
      service.submitRegistration(
        {
          branchId: BRANCH_1,
          registrationType: 'enroll',
          fullName: 'Nguyễn An',
          dateOfBirth: '2000-01-01',
          gender: Gender.male,
          phone: '0901112222',
          desiredClassId: CLASS_1,
        },
        '10.0.0.2',
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('creates trial/pending student, logs PUBLIC_REGISTRATION_SUBMITTED audit, and enforces IP rate limit (429)', async () => {
    prisma.student.create.mockResolvedValue({
      id: 'st-pub-1',
      studentCode: 'VS-20261224-ABCD',
      fullName: 'Bé Bảo An',
      status: StudentStatus.trial,
      branchId: BRANCH_1,
      consentGuardianAt: new Date(),
    });

    const res = await service.submitRegistration(
      {
        branchId: BRANCH_1,
        registrationType: 'trial',
        fullName: 'Bé Bảo An',
        dateOfBirth: '2017-05-10',
        gender: Gender.female,
        phone: '0903334444',
        guardianName: 'Anh Minh',
        guardianPhone: '0903334444',
        guardianConsentConfirmed: true,
        desiredClassId: CLASS_1,
        healthNote: 'Dị ứng nhẹ',
      },
      '10.0.0.9',
    );

    expect(res.status).toBe(StudentStatus.trial);
    expect(res.studentCode).toBe('VS-20261224-ABCD');
    expect(prisma.student.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          healthNote:
            'Đăng ký lớp: Lớp Thiếu Nhi Cơ Bản (CLS-TN-01) | Phụ huynh: Anh Minh - 0903334444 | Ghi chú: Dị ứng nhẹ',
        }),
      }),
    );
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: null,
        actorRole: 'PUBLIC',
        action: 'PUBLIC_REGISTRATION_SUBMITTED',
        entityType: 'student',
        entityId: 'st-pub-1',
        afterData: expect.objectContaining({
          desiredClassId: CLASS_1,
          desiredClassCode: 'CLS-TN-01',
          hasGuardianInfo: true,
          maskedGuardianPhone: '090***4444',
          registrationType: 'trial',
        }),
      }),
    );
    // BUG-05: Ensure plaintext guardianName / guardianPhone are NOT logged in audit_logs
    const loggedAfter = auditService.log.mock.calls[0][0].afterData as Record<
      string,
      unknown
    >;
    expect(loggedAfter).not.toHaveProperty('guardianName');
    expect(loggedAfter).not.toHaveProperty('guardianPhone');
    expect(JSON.stringify(loggedAfter)).not.toContain('Anh Minh');
    expect(JSON.stringify(loggedAfter)).not.toContain('0903334444');

    // Remaining 9 calls from same IP succeed, 11th throws 429 PUBLIC_REGISTRATION_RATE_LIMITED
    for (let i = 0; i < 9; i += 1) {
      await service.submitRegistration(
        {
          branchId: BRANCH_1,
          registrationType: 'enroll',
          fullName: `Người lớn ${i}`,
          dateOfBirth: '2000-01-01',
          gender: Gender.male,
          phone: `090000000${i}`,
        },
        '10.0.0.9',
      );
    }

    try {
      await service.submitRegistration(
        {
          branchId: BRANCH_1,
          registrationType: 'enroll',
          fullName: 'Spammer',
          dateOfBirth: '2000-01-01',
          gender: Gender.male,
          phone: '0909999999',
        },
        '10.0.0.9',
      );
      fail('Expected 429 HttpException');
    } catch (err) {
      expect(err).toBeInstanceOf(HttpException);
      expect((err as HttpException).getStatus()).toBe(
        HttpStatus.TOO_MANY_REQUESTS,
      );
      expect((err as HttpException).getResponse()).toEqual(
        expect.objectContaining({ code: 'PUBLIC_REGISTRATION_RATE_LIMITED' }),
      );
    }
  });

  it('BUG-06: trims whitespace-only strings and validates phone format in PublicRegistrationDto', async () => {
    const invalidDto = plainToInstance(PublicRegistrationDto, {
      branchId: BRANCH_1,
      registrationType: 'trial',
      fullName: '     ',
      dateOfBirth: '2000-01-01',
      gender: Gender.male,
      phone: 'abc-invalid',
      guardianPhone: '123',
    });

    const errors = await validate(invalidDto);
    const failedProps = errors.map((e) => e.property);
    expect(failedProps).toContain('fullName');
    expect(failedProps).toContain('phone');
    expect(failedProps).toContain('guardianPhone');
  });
});
