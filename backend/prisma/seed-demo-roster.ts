import * as fs from 'fs';
import * as path from 'path';
import * as bcrypt from 'bcryptjs';
import {
  EnrollmentStatus,
  Gender,
  PrismaClient,
  RecordStatus,
  StudentStatus,
} from '@prisma/client';

type TargetClassCode = 'CLS-TN-01' | 'CLS-TL-02' | 'CLS-NL-03';

interface DemoStudentSeed {
  studentCode: string;
  fullName: string;
  gender: Gender;
  dateOfBirth: string; // YYYY-MM-DD
  beltCode: string;
  classCode: TargetClassCode;
  phone?: string;
  healthNote?: string;
  needsGuardianConsent: boolean;
}

const TARGET_CLASS_CODES: TargetClassCode[] = [
  'CLS-TN-01',
  'CLS-TL-02',
  'CLS-NL-03',
];

const DEMO_STUDENTS: DemoStudentSeed[] = [
  // ==========================================
  // CLS-TN-01: Lớp Thiếu Nhi Cơ Bản (17 học viên -> tổng 20/20)
  // Sinh 2016-2019 (7-10 tuổi)
  // ==========================================
  {
    studentCode: 'VS-202612-009',
    fullName: 'Nguyễn Gia Hưng',
    gender: Gender.male,
    dateOfBirth: '2017-03-14',
    beltCode: 'WHITE',
    classCode: 'CLS-TN-01',
    needsGuardianConsent: true,
  },
  {
    studentCode: 'VS-202612-010',
    fullName: 'Trần Bảo Ngọc',
    gender: Gender.female,
    dateOfBirth: '2018-06-22',
    beltCode: 'WHITE',
    classCode: 'CLS-TN-01',
    needsGuardianConsent: true,
  },
  {
    studentCode: 'VS-202612-011',
    fullName: 'Lê Đức Anh',
    gender: Gender.male,
    dateOfBirth: '2016-09-05',
    beltCode: 'YELLOW_STRIPE',
    classCode: 'CLS-TN-01',
    needsGuardianConsent: true,
  },
  {
    studentCode: 'VS-202612-012',
    fullName: 'Phạm Minh Thư',
    gender: Gender.female,
    dateOfBirth: '2017-11-18',
    beltCode: 'YELLOW_STRIPE',
    classCode: 'CLS-TN-01',
    healthNote: 'Dị ứng thời tiết nhẹ khi trời trở lạnh',
    needsGuardianConsent: true,
  },
  {
    studentCode: 'VS-202612-013',
    fullName: 'Hoàng Nhật Minh',
    gender: Gender.male,
    dateOfBirth: '2016-02-27',
    beltCode: 'YELLOW',
    classCode: 'CLS-TN-01',
    needsGuardianConsent: true,
  },
  {
    studentCode: 'VS-202612-014',
    fullName: 'Vũ Ngọc Diệp',
    gender: Gender.female,
    dateOfBirth: '2018-08-09',
    beltCode: 'WHITE',
    classCode: 'CLS-TN-01',
    needsGuardianConsent: true,
  },
  {
    studentCode: 'VS-202612-015',
    fullName: 'Đặng Quốc Bảo',
    gender: Gender.male,
    dateOfBirth: '2017-05-12',
    beltCode: 'YELLOW',
    classCode: 'CLS-TN-01',
    needsGuardianConsent: true,
  },
  {
    studentCode: 'VS-202612-016',
    fullName: 'Bùi Phương Linh',
    gender: Gender.female,
    dateOfBirth: '2016-12-03',
    beltCode: 'GREEN_STRIPE',
    classCode: 'CLS-TN-01',
    needsGuardianConsent: true,
  },
  {
    studentCode: 'VS-202612-017',
    fullName: 'Đỗ Minh Quân',
    gender: Gender.male,
    dateOfBirth: '2019-01-25',
    beltCode: 'WHITE',
    classCode: 'CLS-TN-01',
    needsGuardianConsent: true,
  },
  {
    studentCode: 'VS-202612-018',
    fullName: 'Ngô Hà Vy',
    gender: Gender.female,
    dateOfBirth: '2018-04-17',
    beltCode: 'YELLOW_STRIPE',
    classCode: 'CLS-TN-01',
    needsGuardianConsent: true,
  },
  {
    studentCode: 'VS-202612-019',
    fullName: 'Dương Tuấn Kiệt',
    gender: Gender.male,
    dateOfBirth: '2016-07-30',
    beltCode: 'GREEN',
    classCode: 'CLS-TN-01',
    needsGuardianConsent: true,
  },
  {
    studentCode: 'VS-202612-020',
    fullName: 'Lý Thảo Nhi',
    gender: Gender.female,
    dateOfBirth: '2017-10-11',
    beltCode: 'YELLOW',
    classCode: 'CLS-TN-01',
    needsGuardianConsent: true,
  },
  {
    studentCode: 'VS-202612-021',
    fullName: 'Phan Gia Khánh',
    gender: Gender.male,
    dateOfBirth: '2019-03-08',
    beltCode: 'WHITE',
    classCode: 'CLS-TN-01',
    needsGuardianConsent: true,
  },
  {
    studentCode: 'VS-202612-022',
    fullName: 'Trương Khánh Huyền',
    gender: Gender.female,
    dateOfBirth: '2016-05-19',
    beltCode: 'GREEN_STRIPE',
    classCode: 'CLS-TN-01',
    needsGuardianConsent: true,
  },
  {
    studentCode: 'VS-202612-023',
    fullName: 'Võ Thành Đạt',
    gender: Gender.male,
    dateOfBirth: '2017-08-24',
    beltCode: 'YELLOW_STRIPE',
    classCode: 'CLS-TN-01',
    needsGuardianConsent: true,
  },
  {
    studentCode: 'VS-202612-024',
    fullName: 'Nguyễn Ngọc Ánh',
    gender: Gender.female,
    dateOfBirth: '2018-11-02',
    beltCode: 'WHITE',
    classCode: 'CLS-TN-01',
    needsGuardianConsent: true,
  },
  {
    studentCode: 'VS-202612-025',
    fullName: 'Trịnh Hải Đăng',
    gender: Gender.male,
    dateOfBirth: '2016-04-15',
    beltCode: 'GREEN',
    classCode: 'CLS-TN-01',
    needsGuardianConsent: true,
  },

  // ==========================================
  // CLS-TL-02: Lớp Thiếu Niên Quyền & Đối Kháng (10 học viên -> tổng 12/20)
  // Sinh 2011-2015 (11-15 tuổi)
  // ==========================================
  {
    studentCode: 'VS-202612-026',
    fullName: 'Nguyễn Hoàng Phúc',
    gender: Gender.male,
    dateOfBirth: '2013-02-11',
    beltCode: 'GREEN',
    classCode: 'CLS-TL-02',
    needsGuardianConsent: true,
  },
  {
    studentCode: 'VS-202612-027',
    fullName: 'Trần Thảo My',
    gender: Gender.female,
    dateOfBirth: '2014-07-19',
    beltCode: 'BLUE_STRIPE',
    classCode: 'CLS-TL-02',
    needsGuardianConsent: true,
  },
  {
    studentCode: 'VS-202612-028',
    fullName: 'Lê Quang Huy',
    gender: Gender.male,
    dateOfBirth: '2012-09-28',
    beltCode: 'BLUE',
    classCode: 'CLS-TL-02',
    healthNote: 'Từng bong gân cổ chân trái nhẹ tháng 10/2026, cần khởi động kỹ',
    needsGuardianConsent: true,
  },
  {
    studentCode: 'VS-202612-029',
    fullName: 'Phạm Yến Nhi',
    gender: Gender.female,
    dateOfBirth: '2015-03-06',
    beltCode: 'YELLOW',
    classCode: 'CLS-TL-02',
    needsGuardianConsent: true,
  },
  {
    studentCode: 'VS-202612-030',
    fullName: 'Huỳnh Tấn Phát',
    gender: Gender.male,
    dateOfBirth: '2011-11-14',
    beltCode: 'RED_STRIPE',
    classCode: 'CLS-TL-02',
    needsGuardianConsent: true,
  },
  {
    studentCode: 'VS-202612-031',
    fullName: 'Vũ Thanh Trúc',
    gender: Gender.female,
    dateOfBirth: '2013-05-23',
    beltCode: 'GREEN_STRIPE',
    classCode: 'CLS-TL-02',
    needsGuardianConsent: true,
  },
  {
    studentCode: 'VS-202612-032',
    fullName: 'Đặng Gia Huy',
    gender: Gender.male,
    dateOfBirth: '2014-10-08',
    beltCode: 'BLUE',
    classCode: 'CLS-TL-02',
    needsGuardianConsent: true,
  },
  {
    studentCode: 'VS-202612-033',
    fullName: 'Bùi Ngọc Hân',
    gender: Gender.female,
    dateOfBirth: '2012-01-30',
    beltCode: 'RED',
    classCode: 'CLS-TL-02',
    needsGuardianConsent: true,
  },
  {
    studentCode: 'VS-202612-034',
    fullName: 'Đỗ Anh Khoa',
    gender: Gender.male,
    dateOfBirth: '2015-08-12',
    beltCode: 'GREEN',
    classCode: 'CLS-TL-02',
    needsGuardianConsent: true,
  },
  {
    studentCode: 'VS-202612-035',
    fullName: 'Ngô Bảo Châu',
    gender: Gender.female,
    dateOfBirth: '2011-06-25',
    beltCode: 'RED_STRIPE',
    classCode: 'CLS-TL-02',
    needsGuardianConsent: true,
  },

  // ==========================================
  // CLS-NL-03: Lớp Thanh Niên & Người Lớn (6 học viên -> tổng 7, unlimited)
  // Sinh 1998-2008 (>= 18 tuổi)
  // ==========================================
  {
    studentCode: 'VS-202612-036',
    fullName: 'Nguyễn Mạnh Hùng',
    gender: Gender.male,
    dateOfBirth: '2001-04-16',
    beltCode: 'BLUE',
    classCode: 'CLS-NL-03',
    phone: '0912345036',
    needsGuardianConsent: false,
  },
  {
    studentCode: 'VS-202612-037',
    fullName: 'Trần Thị Thu Trang',
    gender: Gender.female,
    dateOfBirth: '2004-09-21',
    beltCode: 'GREEN',
    classCode: 'CLS-NL-03',
    phone: '0912345037',
    needsGuardianConsent: false,
  },
  {
    studentCode: 'VS-202612-038',
    fullName: 'Lê Quốc Việt',
    gender: Gender.male,
    dateOfBirth: '1998-12-07',
    beltCode: 'RED',
    classCode: 'CLS-NL-03',
    phone: '0912345038',
    healthNote: 'Cận nhẹ, tháo kính khi tập đối kháng',
    needsGuardianConsent: false,
  },
  {
    studentCode: 'VS-202612-039',
    fullName: 'Phạm Hải Yến',
    gender: Gender.female,
    dateOfBirth: '2006-05-14',
    beltCode: 'YELLOW',
    classCode: 'CLS-NL-03',
    phone: '0912345039',
    needsGuardianConsent: false,
  },
  {
    studentCode: 'VS-202612-040',
    fullName: 'Hoàng Văn Sơn',
    gender: Gender.male,
    dateOfBirth: '2000-08-03',
    beltCode: 'BLACK_STRIPE',
    classCode: 'CLS-NL-03',
    phone: '0912345040',
    needsGuardianConsent: false,
  },
  {
    studentCode: 'VS-202612-041',
    fullName: 'Vũ Minh Châu',
    gender: Gender.female,
    dateOfBirth: '2008-02-28',
    beltCode: 'BLUE_STRIPE',
    classCode: 'CLS-NL-03',
    phone: '0912345041',
    needsGuardianConsent: false,
  },
];

function ensureDatabaseUrlLoaded(): string {
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'Từ chối chạy seed-demo-roster trong môi trường production (NODE_ENV=production).',
    );
  }

  if (process.env.DATABASE_URL?.trim()) {
    return process.env.DATABASE_URL.trim();
  }

  const candidateEnvPaths = [
    path.resolve(__dirname, '../.env'),
    path.resolve(__dirname, '../../.env'),
  ];

  for (const envPath of candidateEnvPaths) {
    if (!fs.existsSync(envPath)) continue;
    const raw = fs.readFileSync(envPath, 'utf-8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const match = trimmed.match(/^DATABASE_URL\s*=\s*(.+)$/);
      if (match) {
        const value = match[1].trim().replace(/^["']|["']$/g, '');
        if (value) {
          process.env.DATABASE_URL = value;
          return value;
        }
      }
    }
  }

  throw new Error(
    'Thiếu biến môi trường DATABASE_URL (không tìm thấy trong env hoặc file .env). Hãy cấu hình DATABASE_URL rõ ràng trước khi chạy prisma:seed:demo.',
  );
}

async function main() {
  ensureDatabaseUrlLoaded();

  const prisma = new PrismaClient();
  try {
    const branch =
      (await prisma.branch.findUnique({ where: { code: 'CN-01' } })) ??
      (await prisma.branch.findFirst({
        where: { status: RecordStatus.active },
        orderBy: { code: 'asc' },
      })) ??
      (await prisma.branch.findFirst({ orderBy: { code: 'asc' } }));

    if (!branch) {
      throw new Error(
        'Không tìm thấy chi nhánh nào trong CSDL. Hãy chạy `npm run prisma:seed` trước.',
      );
    }

    const beltRanks = await prisma.beltRank.findMany({
      orderBy: { sortOrder: 'asc' },
      select: { id: true, code: true },
    });
    const beltIdByCode = new Map(beltRanks.map((b) => [b.code, b.id]));
    const fallbackBeltId =
      beltIdByCode.get('WHITE') ?? beltRanks[0]?.id ?? null;

    const targetClasses = await prisma.trainingClass.findMany({
      where: { code: { in: TARGET_CLASS_CODES } },
      select: {
        id: true,
        code: true,
        name: true,
        branchId: true,
        maxCapacity: true,
      },
    });
    const classByCode = new Map(targetClasses.map((cls) => [cls.code, cls]));

    const missingClasses = TARGET_CLASS_CODES.filter(
      (code) => !classByCode.has(code),
    );
    if (missingClasses.length > 0) {
      console.warn(
        `[seed-demo-roster] Cảnh báo: Không tìm thấy lớp ${missingClasses.join(', ')} — các học viên thuộc lớp này sẽ được bỏ qua ghi danh.`,
      );
    }
    if (classByCode.size === 0) {
      throw new Error(
        `Không tìm thấy bất kỳ lớp mục tiêu nào (${TARGET_CLASS_CODES.join(', ')}) trong CSDL.`,
      );
    }

    // Track current active count per class to respect maxCapacity (CR-02)
    const activeCountByClassId = new Map<string, number>();
    for (const cls of targetClasses) {
      const count = await prisma.enrollment.count({
        where: { classId: cls.id, status: EnrollmentStatus.active },
      });
      activeCountByClassId.set(cls.id, count);
    }

    const baseEnrolledAtMs = Date.parse('2026-12-10T01:00:00.000Z');
    const consentTimestamp = new Date('2026-12-01T08:00:00.000Z');

    let studentsCreated = 0;
    let studentsExisting = 0;
    let enrollmentsCreated = 0;
    let enrollmentsExisting = 0;
    let enrollmentsSkippedFull = 0;

    for (let index = 0; index < DEMO_STUDENTS.length; index += 1) {
      const item = DEMO_STUDENTS[index];
      const targetClass = classByCode.get(item.classCode);
      const studentBranchId = targetClass?.branchId ?? branch.id;
      const beltId = beltIdByCode.get(item.beltCode) ?? fallbackBeltId;

      const existingStudent = await prisma.student.findUnique({
        where: { studentCode: item.studentCode },
        select: { id: true },
      });

      const student = await prisma.student.upsert({
        where: { studentCode: item.studentCode },
        update: {},
        create: {
          branchId: studentBranchId,
          studentCode: item.studentCode,
          fullName: item.fullName,
          dateOfBirth: new Date(`${item.dateOfBirth}T00:00:00.000Z`),
          gender: item.gender,
          phone: item.phone ?? null,
          healthNote: item.healthNote ?? null,
          currentBeltId: beltId,
          consentGuardianAt: item.needsGuardianConsent
            ? consentTimestamp
            : null,
          status: StudentStatus.active,
        },
        select: { id: true, studentCode: true },
      });

      if (existingStudent) {
        studentsExisting += 1;
      } else {
        studentsCreated += 1;
      }

      if (!targetClass) {
        continue;
      }

      const existingEnrollment = await prisma.enrollment.findFirst({
        where: {
          classId: targetClass.id,
          studentId: student.id,
          status: EnrollmentStatus.active,
        },
        select: { id: true },
      });

      if (existingEnrollment) {
        enrollmentsExisting += 1;
        continue;
      }

      const currentCount = activeCountByClassId.get(targetClass.id) ?? 0;
      if (targetClass.maxCapacity > 0 && currentCount >= targetClass.maxCapacity) {
        enrollmentsSkippedFull += 1;
        continue;
      }

      const enrolledAt = new Date(baseEnrolledAtMs + index * 60_000);
      await prisma.enrollment.create({
        data: {
          classId: targetClass.id,
          studentId: student.id,
          enrolledAt,
          status: EnrollmentStatus.active,
        },
      });

      activeCountByClassId.set(targetClass.id, currentCount + 1);
      enrollmentsCreated += 1;
    }

    console.log('=== Demo Roster Seed Summary ===');
    console.log(`Branch: ${branch.code} (${branch.name})`);
    console.log(
      `Students: created=${studentsCreated}, alreadyExisted=${studentsExisting}, totalProcessed=${DEMO_STUDENTS.length}`,
    );
    console.log(
      `Enrollments: created=${enrollmentsCreated}, alreadyExisted=${enrollmentsExisting}, skippedFull=${enrollmentsSkippedFull}`,
    );

    for (const code of TARGET_CLASS_CODES) {
      const cls = classByCode.get(code);
      if (!cls) {
        console.log(`  - ${code}: NOT FOUND`);
        continue;
      }
      const activeCount = await prisma.enrollment.count({
        where: { classId: cls.id, status: EnrollmentStatus.active },
      });
      const capLabel =
        cls.maxCapacity > 0 ? String(cls.maxCapacity) : 'unlimited';
      console.log(`  - ${cls.code} (${cls.name}): ${activeCount}/${capLabel} active`);
    }

    // ==========================================
    // Seed Dev Portal Accounts (non-production only, idempotent)
    // ==========================================
    console.log('=== Dev Portal Accounts ===');

    const parentRole = await prisma.role.findUnique({
      where: { code: 'PARENT' },
      select: { id: true },
    });
    if (parentRole) {
      const parentEmail = 'phuhuynh@taekwondo.local';
      const parentPhone = '0900000003';
      let parentUser = await prisma.user.findUnique({
        where: { email: parentEmail },
        select: { id: true, email: true, fullName: true },
      });
      const parentCreated = !parentUser;

      if (!parentUser) {
        const phoneTaken = await prisma.user.findUnique({
          where: { phone: parentPhone },
          select: { id: true },
        });
        const passwordHash = await bcrypt.hash('Parent@123', 12);
        parentUser = await prisma.user.create({
          data: {
            fullName: 'Nguyễn Văn Hùng',
            email: parentEmail,
            phone: phoneTaken ? null : parentPhone,
            passwordHash,
            userRoles: {
              create: [{ roleId: parentRole.id, branchId: branch.id }],
            },
          },
          select: { id: true, email: true, fullName: true },
        });
      } else {
        if (parentUser.fullName.includes('(Dev)')) {
          await prisma.user.update({
            where: { id: parentUser.id },
            data: { fullName: 'Nguyễn Văn Hùng' },
          });
        }
        const hasRole = await prisma.userRole.findFirst({
          where: { userId: parentUser.id, roleId: parentRole.id },
          select: { id: true },
        });
        if (!hasRole) {
          await prisma.userRole.create({
            data: {
              userId: parentUser.id,
              roleId: parentRole.id,
              branchId: branch.id,
            },
          });
        }
      }

      let familyAccount = await prisma.familyAccount.findUnique({
        where: { userId: parentUser.id },
        select: { id: true, guardianName: true },
      });
      if (!familyAccount) {
        familyAccount = await prisma.familyAccount.create({
          data: {
            branchId: branch.id,
            userId: parentUser.id,
            guardianName: 'Nguyễn Văn Hùng',
            phone: parentPhone,
            email: parentEmail,
          },
          select: { id: true, guardianName: true },
        });
      } else if (familyAccount.guardianName.includes('(Dev)')) {
        await prisma.familyAccount.update({
          where: { id: familyAccount.id },
          data: { guardianName: 'Nguyễn Văn Hùng' },
        });
      }

      const targetChildCodes = ['VS-202612-001', 'VS-202612-002'];
      const children = await prisma.student.findMany({
        where: { studentCode: { in: targetChildCodes } },
        select: { id: true, studentCode: true, familyAccountId: true },
      });
      const linkedCodes: string[] = [];
      for (const child of children) {
        if (!child.familyAccountId) {
          await prisma.student.update({
            where: { id: child.id },
            data: { familyAccountId: familyAccount.id },
          });
          linkedCodes.push(child.studentCode);
        } else if (child.familyAccountId === familyAccount.id) {
          linkedCodes.push(child.studentCode);
        }
      }

      console.log(
        `  - PARENT (${parentEmail}): ${parentCreated ? 'created' : 'alreadyExisted'}, linkedStudents=[${linkedCodes.join(', ')}]`,
      );
    } else {
      console.warn(
        '[seed-demo-roster] Cảnh báo: Không tìm thấy vai trò PARENT, bỏ qua tạo tài khoản phụ huynh.',
      );
    }

    const studentRole = await prisma.role.findUnique({
      where: { code: 'STUDENT' },
      select: { id: true },
    });
    if (studentRole) {
      const studentEmail = 'hocvien@taekwondo.local';
      const studentPhone = '0900000004';
      let studentUser = await prisma.user.findUnique({
        where: { email: studentEmail },
        select: { id: true, email: true },
      });
      const studentUserCreated = !studentUser;

      if (!studentUser) {
        const phoneTaken = await prisma.user.findUnique({
          where: { phone: studentPhone },
          select: { id: true },
        });
        const passwordHash = await bcrypt.hash('Student@123', 12);
        studentUser = await prisma.user.create({
          data: {
            fullName: 'Hoàng Tuấn Kiệt',
            email: studentEmail,
            phone: phoneTaken ? null : studentPhone,
            passwordHash,
            userRoles: {
              create: [{ roleId: studentRole.id, branchId: branch.id }],
            },
          },
          select: { id: true, email: true },
        });
      } else {
        await prisma.user.updateMany({
          where: { id: studentUser.id, fullName: { contains: '(Dev)' } },
          data: { fullName: 'Hoàng Tuấn Kiệt' },
        });
        const hasRole = await prisma.userRole.findFirst({
          where: { userId: studentUser.id, roleId: studentRole.id },
          select: { id: true },
        });
        if (!hasRole) {
          await prisma.userRole.create({
            data: {
              userId: studentUser.id,
              roleId: studentRole.id,
              branchId: branch.id,
            },
          });
        }
      }

      const targetStudent = await prisma.student.findUnique({
        where: { studentCode: 'VS-202612-006' },
        select: { id: true, studentCode: true, userId: true },
      });
      let linkedStudentCode = 'none';
      if (targetStudent) {
        if (!targetStudent.userId) {
          await prisma.student.update({
            where: { id: targetStudent.id },
            data: { userId: studentUser.id },
          });
          linkedStudentCode = targetStudent.studentCode;
        } else if (targetStudent.userId === studentUser.id) {
          linkedStudentCode = targetStudent.studentCode;
        }
      }

      console.log(
        `  - STUDENT (${studentEmail}): ${studentUserCreated ? 'created' : 'alreadyExisted'}, linkedStudent=${linkedStudentCode}`,
      );
    } else {
      console.warn(
        '[seed-demo-roster] Cảnh báo: Không tìm thấy vai trò STUDENT, bỏ qua tạo tài khoản học viên.',
      );
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(
    '[seed-demo-roster] Failed:',
    error instanceof Error ? error.message : error,
  );
  process.exit(1);
});
