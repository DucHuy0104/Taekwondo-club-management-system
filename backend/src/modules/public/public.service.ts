import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ClassStatus, RecordStatus, StudentStatus } from '@prisma/client';
import { randomBytes } from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import {
  calculateAge,
  getVnTodayUtcDate,
} from '../students/utils/student-age.util';
import { PublicRegistrationDto } from './dto/public-registration.dto';
import { PublicRegistrationRateLimiterService } from './public-registration-rate-limiter.service';

const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

@Injectable()
export class PublicService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly rateLimiter: PublicRegistrationRateLimiterService,
  ) {}

  async getCatalog() {
    const [minIndependentStudentAge, branches, classes, tuitionPlans] =
      await Promise.all([
        this.getMinIndependentStudentAge(),
        this.prisma.branch.findMany({
          where: { status: RecordStatus.active },
          orderBy: { code: 'asc' },
          select: {
            id: true,
            code: true,
            name: true,
            address: true,
          },
        }),
        this.prisma.trainingClass.findMany({
          where: {
            status: { in: [ClassStatus.open, ClassStatus.active] },
            branch: { status: RecordStatus.active },
          },
          orderBy: [{ code: 'asc' }],
          select: {
            id: true,
            code: true,
            name: true,
            targetGroup: true,
            colorHex: true,
            branchId: true,
            schedules: {
              orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
              select: {
                dayOfWeek: true,
                startTime: true,
                endTime: true,
                roomName: true,
              },
            },
          },
        }),
        this.prisma.tuitionPlan.findMany({
          where: {
            isActive: true,
            branch: { status: RecordStatus.active },
          },
          orderBy: [{ priceVnd: 'asc' }, { code: 'asc' }],
          select: {
            id: true,
            code: true,
            name: true,
            billingCycle: true,
            priceVnd: true,
            branchId: true,
          },
        }),
      ]);

    return {
      minIndependentStudentAge,
      branches,
      classes,
      tuitionPlans: tuitionPlans.map((plan) => ({
        id: plan.id,
        code: plan.code,
        name: plan.name,
        billingCycle: plan.billingCycle,
        priceVnd: Number(plan.priceVnd),
        branchId: plan.branchId,
      })),
    };
  }

  async submitRegistration(
    dto: PublicRegistrationDto,
    ipAddress?: string | null,
  ) {
    this.rateLimiter.assertAllowedAndConsume(ipAddress ?? 'unknown');

    const vnToday = getVnTodayUtcDate();
    const dob = this.parseAndValidateDob(dto.dateOfBirth, vnToday);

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

    let desiredClass: {
      id: string;
      code: string;
      name: string;
      branchId: string;
      status: ClassStatus;
    } | null = null;

    if (dto.desiredClassId) {
      desiredClass = await this.prisma.trainingClass.findUnique({
        where: { id: dto.desiredClassId },
        select: { id: true, code: true, name: true, branchId: true, status: true },
      });
      const isOpenOrActive =
        desiredClass?.status === ClassStatus.open ||
        desiredClass?.status === ClassStatus.active;

      if (
        !desiredClass ||
        desiredClass.branchId !== dto.branchId ||
        !isOpenOrActive
      ) {
        throw new BadRequestException({
          code: 'INVALID_DESIRED_CLASS',
          message:
            'Lớp học mong muốn không tồn tại, không thuộc chi nhánh đã chọn hoặc hiện ngừng nhận học viên.',
          details: [{ field: 'desiredClassId' }],
        });
      }
    }

    const minAge = await this.getMinIndependentStudentAge(dto.branchId);
    const age = calculateAge(dob, vnToday);
    const guardianName = dto.guardianName?.trim() || null;
    const guardianPhone = dto.guardianPhone?.trim() || null;

    if (age < minAge && (!guardianName || !guardianPhone)) {
      throw new UnprocessableEntityException({
        code: 'GUARDIAN_INFO_REQUIRED',
        message: `Võ sinh dưới ${minAge} tuổi cần cung cấp đầy đủ họ tên và số điện thoại phụ huynh/người giám hộ.`,
        details: [{ age, minAge }],
      });
    }

    const whiteBelt = await this.prisma.beltRank.findUnique({
      where: { code: 'WHITE' },
      select: { id: true },
    });

    const studentCode = this.generateStudentCode(vnToday);
    const status =
      dto.registrationType === 'trial'
        ? StudentStatus.trial
        : StudentStatus.pending;

    const formattedHealthNote = this.buildRegistrationNote({
      desiredClass,
      guardianName,
      guardianPhone,
      healthNote: dto.healthNote?.trim() || null,
    });

    const created = await this.prisma.student.create({
      data: {
        branchId: dto.branchId,
        studentCode,
        fullName: dto.fullName.trim(),
        dateOfBirth: dob,
        gender: dto.gender,
        phone: dto.phone.trim(),
        healthNote: formattedHealthNote,
        currentBeltId: whiteBelt?.id ?? null,
        consentGuardianAt: dto.guardianConsentConfirmed ? new Date() : null,
        status,
      },
      select: {
        id: true,
        studentCode: true,
        fullName: true,
        status: true,
        branchId: true,
        consentGuardianAt: true,
      },
    });

    await this.auditService.log({
      actorId: null,
      actorRole: 'PUBLIC',
      action: 'PUBLIC_REGISTRATION_SUBMITTED',
      entityType: 'student',
      entityId: created.id,
      afterData: {
        studentCode: created.studentCode,
        branchId: created.branchId,
        registrationType: dto.registrationType,
        status: created.status,
        desiredClassId: dto.desiredClassId ?? null,
        desiredClassCode: desiredClass?.code ?? null,
        hasGuardianInfo: Boolean(guardianName || guardianPhone),
        maskedGuardianPhone: this.maskPhone(guardianPhone),
        hasGuardianConsent: Boolean(created.consentGuardianAt),
      },
      ipAddress: ipAddress ?? null,
    });

    return {
      studentCode: created.studentCode,
      fullName: created.fullName,
      status: created.status,
      message:
        dto.registrationType === 'trial'
          ? 'Đăng ký tập thử thành công! CLB sẽ liên hệ xác nhận lịch buổi tập sớm nhất.'
          : 'Đã gửi hồ sơ đăng ký học thành công! CLB sẽ liên hệ xác nhận và xếp lớp cho bạn.',
    };
  }

  private buildRegistrationNote(input: {
    desiredClass: { code: string; name: string } | null;
    guardianName: string | null;
    guardianPhone: string | null;
    healthNote: string | null;
  }): string | null {
    const metadataParts: string[] = [];
    if (input.desiredClass) {
      metadataParts.push(
        `Đăng ký lớp: ${input.desiredClass.name} (${input.desiredClass.code})`,
      );
    }
    if (input.guardianName || input.guardianPhone) {
      const guardianText = [input.guardianName, input.guardianPhone]
        .filter(Boolean)
        .join(' - ');
      metadataParts.push(`Phụ huynh: ${guardianText}`);
    }

    if (metadataParts.length === 0) {
      return input.healthNote;
    }

    if (input.healthNote) {
      return `${metadataParts.join(' | ')} | Ghi chú: ${input.healthNote}`;
    }

    return metadataParts.join(' | ');
  }

  private maskPhone(phone: string | null): string | null {
    if (!phone) return null;
    const digits = phone.replace(/\s+/g, '');
    if (digits.length >= 7) {
      return `${digits.slice(0, 3)}***${digits.slice(-4)}`;
    }
    if (digits.length >= 4) {
      return `${digits.slice(0, 2)}***${digits.slice(-2)}`;
    }
    return '***';
  }

  private parseAndValidateDob(dobStr: string, vnToday: Date): Date {
    const trimmed = dobStr.trim();
    if (!DATE_ONLY_REGEX.test(trimmed)) {
      throw new UnprocessableEntityException({
        code: 'INVALID_DATE_OF_BIRTH',
        message: 'Ngày sinh không đúng định dạng YYYY-MM-DD.',
        details: [{ field: 'dateOfBirth' }],
      });
    }

    const dob = new Date(`${trimmed}T00:00:00.000Z`);
    if (
      Number.isNaN(dob.getTime()) ||
      dob.toISOString().slice(0, 10) !== trimmed ||
      dob.getUTCFullYear() < 1920 ||
      dob > vnToday
    ) {
      throw new UnprocessableEntityException({
        code: 'INVALID_DATE_OF_BIRTH',
        message: 'Ngày sinh không hợp lệ hoặc nằm ở tương lai.',
        details: [{ field: 'dateOfBirth' }],
      });
    }

    return dob;
  }

  private async getMinIndependentStudentAge(branchId?: string): Promise<number> {
    let setting = branchId
      ? await this.prisma.systemSetting.findFirst({
          where: { key: 'min_independent_student_age', branchId },
          select: { value: true },
        })
      : null;

    if (!setting) {
      setting = await this.prisma.systemSetting.findFirst({
        where: { key: 'min_independent_student_age', branchId: null },
        select: { value: true },
      });
    }

    const parsed = setting ? Number(setting.value) : 16;
    return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 16;
  }

  private generateStudentCode(vnToday: Date): string {
    const y = vnToday.getUTCFullYear();
    const m = String(vnToday.getUTCMonth() + 1).padStart(2, '0');
    const d = String(vnToday.getUTCDate()).padStart(2, '0');
    const suffix = randomBytes(2).toString('hex').toUpperCase();
    return `VS-${y}${m}${d}-${suffix}`;
  }
}
