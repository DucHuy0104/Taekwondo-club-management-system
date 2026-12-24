import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcryptjs';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { GlobalHttpExceptionFilter } from '../src/common/filters/http-exception.filter';
import { getTodayVnDateKey } from '../src/modules/attendance/attendance.service';
import { RoleCode } from '../src/modules/identity-access/constants/roles.enum';
import { PrismaService } from '../src/prisma/prisma.service';

interface MockUserRecord {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  passwordHash: string;
  status: 'active' | 'locked' | 'inactive';
  createdAt: Date;
  updatedAt: Date;
  userRoles: Array<{
    branchId: string | null;
    role: { id: string; code: RoleCode; name: string };
    branch: null;
  }>;
}

describe('Auth, RBAC & Audit HTTP Integration (UC-01, TC-08, TC-10, TC-12)', () => {
  let app: INestApplication;
  let adminUser: MockUserRecord;
  let instructorUser: MockUserRecord;
  let parentUser: MockUserRecord;
  let studentUser: MockUserRecord;
  const auditStore: Array<Record<string, unknown>> = [];
  const otherSessionId = '99999999-9999-4999-8999-999999999999';
  const subSessionId = '99999999-9999-4999-8999-999999999998';
  const parentChildStudentId = '40000000-0000-4000-8000-000000000011';
  const selfStudentId = '40000000-0000-4000-8000-000000000012';

  beforeAll(async () => {
    const adminHash = await bcrypt.hash('Admin@123456', 4);
    const instHash = await bcrypt.hash('Inst@123456', 4);
    const parentHash = await bcrypt.hash('Parent@123456', 4);
    const studentHash = await bcrypt.hash('Student@123456', 4);

    adminUser = {
      id: '11111111-1111-4111-8111-111111111111',
      fullName: 'Chủ CLB (Admin)',
      email: 'admin@taekwondo.local',
      phone: '0900000001',
      passwordHash: adminHash,
      status: 'active',
      createdAt: new Date(),
      updatedAt: new Date(),
      userRoles: [
        {
          branchId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
          role: { id: 'r-admin', code: RoleCode.ADMIN, name: 'Admin' },
          branch: null,
        },
      ],
    };

    instructorUser = {
      id: '22222222-2222-4222-8222-222222222222',
      fullName: 'Huấn luyện viên CLB',
      email: 'hlv@taekwondo.local',
      phone: '0900000002',
      passwordHash: instHash,
      status: 'active',
      createdAt: new Date(),
      updatedAt: new Date(),
      userRoles: [
        {
          branchId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
          role: { id: 'r-inst', code: RoleCode.INSTRUCTOR, name: 'Huấn luyện viên' },
          branch: null,
        },
      ],
    };

    parentUser = {
      id: '33333333-3333-4333-8333-333333333333',
      fullName: 'Phụ huynh Võ sinh',
      email: 'parent@taekwondo.local',
      phone: '0900000003',
      passwordHash: parentHash,
      status: 'active',
      createdAt: new Date(),
      updatedAt: new Date(),
      userRoles: [
        {
          branchId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
          role: { id: 'r-parent', code: RoleCode.PARENT, name: 'Phụ huynh' },
          branch: null,
        },
      ],
    };

    studentUser = {
      id: '44444444-4444-4444-8444-444444444444',
      fullName: 'Học viên Độc lập',
      email: 'student@taekwondo.local',
      phone: '0900000004',
      passwordHash: studentHash,
      status: 'active',
      createdAt: new Date(),
      updatedAt: new Date(),
      userRoles: [
        {
          branchId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
          role: { id: 'r-student', code: RoleCode.STUDENT, name: 'Học sinh' },
          branch: null,
        },
      ],
    };

    const usersById = new Map<string, MockUserRecord>([
      [adminUser.id, adminUser],
      [instructorUser.id, instructorUser],
      [parentUser.id, parentUser],
      [studentUser.id, studentUser],
    ]);

    const studentsById = new Map<string, Record<string, unknown>>([
      [
        parentChildStudentId,
        {
          id: parentChildStudentId,
          branchId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
          studentCode: 'VS-PARENT-1',
          fullName: 'Bé Con Phụ Huynh',
          status: 'active',
          userId: null,
          branch: {
            id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
            code: 'CN-01',
            name: 'Cơ sở 1',
          },
          currentBelt: null,
          familyAccount: { id: 'fam-1', userId: parentUser.id },
        },
      ],
      [
        selfStudentId,
        {
          id: selfStudentId,
          branchId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
          studentCode: 'VS-SELF-1',
          fullName: 'Học viên Độc lập',
          status: 'active',
          userId: studentUser.id,
          branch: {
            id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
            code: 'CN-01',
            name: 'Cơ sở 1',
          },
          currentBelt: null,
          familyAccount: null,
        },
      ],
    ]);

    const mockPrisma: Record<string, unknown> = {
      $connect: jest.fn(),
      $disconnect: jest.fn(),
      $queryRaw: jest.fn().mockResolvedValue([{ '?column?': 1 }]),
      user: {
        findFirst: jest.fn(async ({ where }: { where: { OR?: Array<{ email?: string; phone?: string }> } }) => {
          const all = Array.from(usersById.values());
          return (
            all.find((u) =>
              where.OR?.some(
                (cond) =>
                  (cond.email && u.email === cond.email) ||
                  (cond.phone && u.phone === cond.phone),
              ),
            ) ?? null
          );
        }),
        findUnique: jest.fn(async ({ where }: { where: { id?: string } }) => {
          return where.id ? (usersById.get(where.id) ?? null) : null;
        }),
        findMany: jest.fn(async () => Array.from(usersById.values())),
        count: jest.fn(async () => usersById.size),
      },
      classSession: {
        findUnique: jest.fn(async ({ where }: { where: { id?: string } }) => {
          if (where.id === otherSessionId) {
            return {
              id: otherSessionId,
              classId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
              sessionDate: new Date(`${getTodayVnDateKey()}T00:00:00.000Z`),
              startTime: '17:30',
              endTime: '19:00',
              status: 'scheduled',
              trainingClass: {
                id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
                branchId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
                code: 'CLS-OTHER',
                name: 'Lớp HLV khác phụ trách',
                colorHex: '#2563EB',
                branch: {
                  id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
                  code: 'CN-01',
                  name: 'Cơ sở 1',
                },
                schedules: [
                  {
                    instructor: {
                      userId: '88888888-8888-4888-8888-888888888888',
                    },
                  },
                ],
              },
              instructor: {
                userId: '88888888-8888-4888-8888-888888888888',
                user: {
                  id: '88888888-8888-4888-8888-888888888888',
                  fullName: 'HLV Khác',
                },
              },
              substituteInstructor: null,
            };
          }
          if (where.id === subSessionId) {
            return {
              id: subSessionId,
              classId: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc2',
              sessionDate: new Date(`${getTodayVnDateKey()}T00:00:00.000Z`),
              startTime: '19:00',
              endTime: '20:30',
              status: 'scheduled',
              trainingClass: {
                id: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc2',
                branchId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
                code: 'CLS-SUB',
                name: 'Lớp Dạy Thay',
                colorHex: '#10B981',
                branch: {
                  id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
                  code: 'CN-01',
                  name: 'Cơ sở 1',
                },
                schedules: [
                  {
                    instructor: {
                      userId: '88888888-8888-4888-8888-888888888888',
                    },
                  },
                ],
              },
              instructor: {
                userId: '88888888-8888-4888-8888-888888888888',
                user: {
                  id: '88888888-8888-4888-8888-888888888888',
                  fullName: 'HLV Khác',
                },
              },
              substituteInstructor: {
                userId: instructorUser.id,
                user: {
                  id: instructorUser.id,
                  fullName: instructorUser.fullName,
                },
              },
            };
          }
          return null;
        }),
        update: jest.fn(async () => ({ status: 'completed' })),
      },
      student: {
        findUnique: jest.fn(async ({ where }: { where: { id?: string } }) => {
          return where.id ? (studentsById.get(where.id) ?? null) : null;
        }),
        findMany: jest.fn(async () => []),
        create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => ({
          id: '40000000-0000-4000-8000-000000000099',
          studentCode: data.studentCode,
          fullName: data.fullName,
          status: data.status,
          branchId: data.branchId,
          consentGuardianAt: data.consentGuardianAt ?? null,
        })),
      },
      branch: {
        findMany: jest.fn(async () => [
          {
            id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
            code: 'CN-01',
            name: 'Cơ sở 1 - Trung tâm',
            address: 'Quận 1',
            status: 'active',
            createdAt: new Date(),
          },
        ]),
        findUnique: jest.fn(async ({ where }: { where: { id?: string } }) =>
          where.id === 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
            ? { id: where.id, status: 'active' }
            : null,
        ),
      },
      trainingClass: {
        findMany: jest.fn(async () => []),
        findUnique: jest.fn(async () => null),
      },
      tuitionPlan: {
        findMany: jest.fn(async () => []),
      },
      beltRank: {
        findUnique: jest.fn(async () => ({ id: 'belt-white' })),
      },
      familyAccount: {
        findMany: jest.fn(async () => []),
        count: jest.fn(async () => 0),
      },
      enrollment: {
        findMany: jest.fn(async () => [{ studentId: parentChildStudentId }]),
        findFirst: jest.fn(async () => null),
      },
      attendance: {
        findMany: jest.fn(async () => []),
        count: jest.fn(async () => 0),
        upsert: jest.fn(async () => ({ id: 'att-sub-1' })),
      },
      systemSetting: {
        findFirst: jest.fn(async () => ({
          key: 'min_independent_student_age',
          value: '16',
        })),
        findMany: jest.fn(async () => [
          { branchId: null, key: 'absence_alert_threshold', value: '3' },
          {
            branchId: null,
            key: 'absence_count_mode',
            value: 'unexcused_only',
          },
        ]),
      },
      notification: {
        findMany: jest.fn(async () => []),
        create: jest.fn(async () => ({ id: 'notif-1' })),
      },
      $transaction: jest.fn(
        async (cb: (tx: unknown) => Promise<unknown>): Promise<unknown> =>
          cb(mockPrisma),
      ),
      auditLog: {
        create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
          const entry = {
            id: `audit-${auditStore.length + 1}`,
            createdAt: new Date(),
            ...data,
          };
          auditStore.push(entry);
          return entry;
        }),
        findMany: jest.fn(async () => [...auditStore].reverse()),
        count: jest.fn(async () => auditStore.length),
      },
    };

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(mockPrisma)
      .compile();

    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    app.useGlobalFilters(new GlobalHttpExceptionFilter());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/v1/health returns 200 ok with database check', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.checks?.database).toBe('up');
  });

  it('POST /api/v1/auth/login validates DTO and returns unified error shape on 400', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ identifier: '', password: '123' });

    expect(res.status).toBe(400);
    expect(res.body).toEqual(
      expect.objectContaining({
        code: expect.any(String),
        message: expect.any(String),
        details: expect.any(Array),
      }),
    );
  });

  it('GET /api/v1/auth/me rejects unauthenticated call with 401 UNAUTHORIZED', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/auth/me');
    expect(res.status).toBe(401);
    expect(res.body.code).toBe('UNAUTHORIZED');
  });

  it('Admin logs in via HttpOnly cookies, accesses /auth/me, /users, and /audit-logs (200)', async () => {
    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ identifier: 'admin@taekwondo.local', password: 'Admin@123456' });

    expect(loginRes.status).toBe(200);
    const rawSetCookie = loginRes.headers['set-cookie'] as
      | string
      | string[]
      | undefined;
    const cookies = Array.isArray(rawSetCookie)
      ? rawSetCookie
      : rawSetCookie
        ? [rawSetCookie]
        : [];
    expect(cookies.length).toBeGreaterThanOrEqual(2);
    expect(
      cookies.some((c) => c.startsWith('access_token=') && c.includes('HttpOnly')),
    ).toBe(true);

    const meRes = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', cookies);
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.roles).toContain(RoleCode.ADMIN);

    const usersRes = await request(app.getHttpServer())
      .get('/api/v1/users')
      .set('Cookie', cookies);
    expect(usersRes.status).toBe(200);
    expect(usersRes.body.items).toHaveLength(4);

    const auditRes = await request(app.getHttpServer())
      .get('/api/v1/audit-logs')
      .set('Cookie', cookies);
    expect(auditRes.status).toBe(200);
    expect(auditRes.body.items.length).toBeGreaterThanOrEqual(1);
    expect(auditRes.body.items[0].action).toBe('AUTH_LOGIN');
  });

  it('Non-Admin (INSTRUCTOR) is blocked with 403 INSUFFICIENT_PERMISSION on admin/management/accounting endpoints (BR-07, BR-08, CR-01)', async () => {
    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ identifier: 'hlv@taekwondo.local', password: 'Inst@123456' });

    expect(loginRes.status).toBe(200);
    const token = loginRes.body.accessToken as string;

    const usersRes = await request(app.getHttpServer())
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${token}`);
    expect(usersRes.status).toBe(403);
    expect(usersRes.body.code).toBe('INSUFFICIENT_PERMISSION');

    const auditRes = await request(app.getHttpServer())
      .get('/api/v1/audit-logs')
      .set('Authorization', `Bearer ${token}`);
    expect(auditRes.status).toBe(403);
    expect(auditRes.body.code).toBe('INSUFFICIENT_PERMISSION');

    const createStudentRes = await request(app.getHttpServer())
      .post('/api/v1/students')
      .set('Authorization', `Bearer ${token}`)
      .send({
        branchId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        fullName: 'Võ sinh Test',
        dateOfBirth: '2014-01-01',
        gender: 'male',
      });
    expect(createStudentRes.status).toBe(403);
    expect(createStudentRes.body.code).toBe('INSUFFICIENT_PERMISSION');

    const createClassRes = await request(app.getHttpServer())
      .post('/api/v1/classes')
      .set('Authorization', `Bearer ${token}`)
      .send({
        branchId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        name: 'Lớp Test RBAC',
        maxCapacity: 15,
      });
    expect(createClassRes.status).toBe(403);
    expect(createClassRes.body.code).toBe('INSUFFICIENT_PERMISSION');

    const createInstructorRes = await request(app.getHttpServer())
      .post('/api/v1/classes/instructors')
      .set('Authorization', `Bearer ${token}`)
      .send({
        branchId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        fullName: 'HLV Test',
        email: 'hlv.rbac@taekwondo.local',
        password: 'Password@123',
      });
    expect(createInstructorRes.status).toBe(403);
    expect(createInstructorRes.body.code).toBe('INSUFFICIENT_PERMISSION');

    const monthlyAccountingRes = await request(app.getHttpServer())
      .get('/api/v1/billing/accounting/monthly?month=2026-12')
      .set('Authorization', `Bearer ${token}`);
    expect(monthlyAccountingRes.status).toBe(403);
    expect(monthlyAccountingRes.body.code).toBe('INSUFFICIENT_PERMISSION');

    const generateInvoicesRes = await request(app.getHttpServer())
      .post('/api/v1/billing/invoices/generate-monthly')
      .set('Authorization', `Bearer ${token}`)
      .send({ billingPeriod: '2026-12' });
    expect(generateInvoicesRes.status).toBe(403);
    expect(generateInvoicesRes.body.code).toBe('INSUFFICIENT_PERMISSION');

    const otherSessionDetailRes = await request(app.getHttpServer())
      .get(`/api/v1/attendance/sessions/${otherSessionId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(otherSessionDetailRes.status).toBe(403);
    expect(otherSessionDetailRes.body.code).toBe('SCOPE_FORBIDDEN');

    const markOtherSessionRes = await request(app.getHttpServer())
      .put(`/api/v1/attendance/sessions/${otherSessionId}/records`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        records: [
          {
            studentId: '40000000-0000-4000-8000-000000000001',
            status: 'present',
          },
        ],
      });
    expect(markOtherSessionRes.status).toBe(403);
    expect(markOtherSessionRes.body.code).toBe('SCOPE_FORBIDDEN');

    const otherStudentHistoryRes = await request(app.getHttpServer())
      .get(`/api/v1/attendance/students/${selfStudentId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(otherStudentHistoryRes.status).toBe(403);
    expect(otherStudentHistoryRes.body.code).toBe('SCOPE_FORBIDDEN');

    // Substitute instructor IS allowed to mark attendance on substituted session
    const subSessionSaveRes = await request(app.getHttpServer())
      .put(`/api/v1/attendance/sessions/${subSessionId}/records`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        records: [
          {
            studentId: parentChildStudentId,
            status: 'present',
          },
        ],
      });
    expect(subSessionSaveRes.status).toBe(200);
    expect(subSessionSaveRes.body.savedCount).toBe(1);
  });

  it('PARENT is blocked with 403 on attendance management & other-family student history, allowed 200 on own child (FR-13, FR-14, BR-07)', async () => {
    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ identifier: 'parent@taekwondo.local', password: 'Parent@123456' });

    expect(loginRes.status).toBe(200);
    const parentToken = loginRes.body.accessToken as string;

    const listSessionsRes = await request(app.getHttpServer())
      .get('/api/v1/attendance/sessions')
      .set('Authorization', `Bearer ${parentToken}`);
    expect(listSessionsRes.status).toBe(403);
    expect(listSessionsRes.body.code).toBe('INSUFFICIENT_PERMISSION');

    const saveRecordsRes = await request(app.getHttpServer())
      .put(`/api/v1/attendance/sessions/${otherSessionId}/records`)
      .set('Authorization', `Bearer ${parentToken}`)
      .send({
        records: [
          {
            studentId: '40000000-0000-4000-8000-000000000001',
            status: 'present',
          },
        ],
      });
    expect(saveRecordsRes.status).toBe(403);
    expect(saveRecordsRes.body.code).toBe('INSUFFICIENT_PERMISSION');

    const alertsRes = await request(app.getHttpServer())
      .get('/api/v1/attendance/alerts')
      .set('Authorization', `Bearer ${parentToken}`);
    expect(alertsRes.status).toBe(403);
    expect(alertsRes.body.code).toBe('INSUFFICIENT_PERMISSION');

    const otherChildRes = await request(app.getHttpServer())
      .get(`/api/v1/attendance/students/${selfStudentId}`)
      .set('Authorization', `Bearer ${parentToken}`);
    expect(otherChildRes.status).toBe(403);
    expect(otherChildRes.body.code).toBe('SCOPE_FORBIDDEN');

    const ownChildRes = await request(app.getHttpServer())
      .get(`/api/v1/attendance/students/${parentChildStudentId}?page=1.5&pageSize=10.5`)
      .set('Authorization', `Bearer ${parentToken}`);
    expect(ownChildRes.status).toBe(200);
    expect(ownChildRes.body.student.id).toBe(parentChildStudentId);
    expect(ownChildRes.body.pagination.page).toBe(1);
    expect(ownChildRes.body.pagination.pageSize).toBe(10);
  });

  it('STUDENT is blocked with 403 on attendance management & other students, allowed 200 on own history (BR-07)', async () => {
    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        identifier: 'student@taekwondo.local',
        password: 'Student@123456',
      });

    expect(loginRes.status).toBe(200);
    const studentToken = loginRes.body.accessToken as string;

    const listSessionsRes = await request(app.getHttpServer())
      .get('/api/v1/attendance/sessions')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(listSessionsRes.status).toBe(403);
    expect(listSessionsRes.body.code).toBe('INSUFFICIENT_PERMISSION');

    const alertsRes = await request(app.getHttpServer())
      .get('/api/v1/attendance/alerts')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(alertsRes.status).toBe(403);
    expect(alertsRes.body.code).toBe('INSUFFICIENT_PERMISSION');

    const otherStudentRes = await request(app.getHttpServer())
      .get(`/api/v1/attendance/students/${parentChildStudentId}`)
      .set('Authorization', `Bearer ${studentToken}`);
    expect(otherStudentRes.status).toBe(403);
    expect(otherStudentRes.body.code).toBe('SCOPE_FORBIDDEN');

    const ownHistoryRes = await request(app.getHttpServer())
      .get(`/api/v1/attendance/students/${selfStudentId}`)
      .set('Authorization', `Bearer ${studentToken}`);
    expect(ownHistoryRes.status).toBe(200);
    expect(ownHistoryRes.body.student.id).toBe(selfStudentId);
  });

  it('Public Portal endpoints work without JWT, return safe catalog, and enforce guardian info under 16 (FR-07)', async () => {
    const catalogRes = await request(app.getHttpServer()).get(
      '/api/v1/public/catalog',
    );
    expect(catalogRes.status).toBe(200);
    expect(catalogRes.body.minIndependentStudentAge).toBe(16);
    expect(catalogRes.body.branches).toHaveLength(1);

    const underAgeMissingGuardianRes = await request(app.getHttpServer())
      .post('/api/v1/public/registrations')
      .send({
        branchId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        registrationType: 'trial',
        fullName: 'Bé Thiếu Phụ Huynh',
        dateOfBirth: '2017-05-10',
        gender: 'male',
        phone: '0901112222',
      });
    expect(underAgeMissingGuardianRes.status).toBe(422);
    expect(underAgeMissingGuardianRes.body.code).toBe('GUARDIAN_INFO_REQUIRED');

    const okRegRes = await request(app.getHttpServer())
      .post('/api/v1/public/registrations')
      .send({
        branchId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        registrationType: 'trial',
        fullName: 'Bé Đăng Ký Hợp Lệ',
        dateOfBirth: '2017-05-10',
        gender: 'female',
        phone: '0901112223',
        guardianName: 'Phụ huynh A',
        guardianPhone: '0901112223',
        guardianConsentConfirmed: true,
      });
    expect(okRegRes.status).toBe(201);
    expect(okRegRes.body.status).toBe('trial');
    expect(okRegRes.body.studentCode).toMatch(/^VS-/);
  });

  it('RBAC & IDOR for settings, families, student account provisioning, instructor/schedule updates, and portal class read (FR-03, FR-06, FR-09..11, BR-07)', async () => {
    const [adminLogin, instLogin, parentLogin, studentLogin] =
      await Promise.all([
        request(app.getHttpServer())
          .post('/api/v1/auth/login')
          .send({
            identifier: 'admin@taekwondo.local',
            password: 'Admin@123456',
          }),
        request(app.getHttpServer())
          .post('/api/v1/auth/login')
          .send({
            identifier: 'hlv@taekwondo.local',
            password: 'Inst@123456',
          }),
        request(app.getHttpServer())
          .post('/api/v1/auth/login')
          .send({
            identifier: 'parent@taekwondo.local',
            password: 'Parent@123456',
          }),
        request(app.getHttpServer())
          .post('/api/v1/auth/login')
          .send({
            identifier: 'student@taekwondo.local',
            password: 'Student@123456',
          }),
      ]);

    const adminToken = adminLogin.body.accessToken as string;
    const instToken = instLogin.body.accessToken as string;
    const parentToken = parentLogin.body.accessToken as string;
    const studentToken = studentLogin.body.accessToken as string;
    const sampleClassId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
    const sampleInstructorId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

    // ADMIN allowed on settings & families
    const adminSettingsRes = await request(app.getHttpServer())
      .get('/api/v1/settings')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminSettingsRes.status).toBe(200);
    expect(adminSettingsRes.body.settings).toHaveLength(6);

    const adminFamiliesRes = await request(app.getHttpServer())
      .get('/api/v1/families')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminFamiliesRes.status).toBe(200);

    // Non-Admin blocked with 403 INSUFFICIENT_PERMISSION on settings, families, account provisioning, instructor/schedule writes
    for (const token of [instToken, parentToken, studentToken]) {
      const settingsRes = await request(app.getHttpServer())
        .get('/api/v1/settings')
        .set('Authorization', `Bearer ${token}`);
      expect(settingsRes.status).toBe(403);
      expect(settingsRes.body.code).toBe('INSUFFICIENT_PERMISSION');

      const patchSettingsRes = await request(app.getHttpServer())
        .patch('/api/v1/settings')
        .set('Authorization', `Bearer ${token}`)
        .send({ settings: [{ key: 'maintenance_mode', value: 'true' }] });
      expect(patchSettingsRes.status).toBe(403);
      expect(patchSettingsRes.body.code).toBe('INSUFFICIENT_PERMISSION');

      const familiesRes = await request(app.getHttpServer())
        .get('/api/v1/families')
        .set('Authorization', `Bearer ${token}`);
      expect(familiesRes.status).toBe(403);
      expect(familiesRes.body.code).toBe('INSUFFICIENT_PERMISSION');

      const provisionRes = await request(app.getHttpServer())
        .post(`/api/v1/students/${selfStudentId}/account`)
        .set('Authorization', `Bearer ${token}`)
        .send({ email: 'test@taekwondo.local', password: 'Password@123' });
      expect(provisionRes.status).toBe(403);
      expect(provisionRes.body.code).toBe('INSUFFICIENT_PERMISSION');

      const patchInstructorRes = await request(app.getHttpServer())
        .patch(`/api/v1/classes/instructors/${sampleInstructorId}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ fullName: 'Hack' });
      expect(patchInstructorRes.status).toBe(403);
      expect(patchInstructorRes.body.code).toBe('INSUFFICIENT_PERMISSION');

      const putSchedulesRes = await request(app.getHttpServer())
        .put(`/api/v1/classes/${sampleClassId}/schedules`)
        .set('Authorization', `Bearer ${token}`)
        .send({
          schedules: [
            {
              instructorId: sampleInstructorId,
              dayOfWeek: 2,
              startTime: '17:30',
              endTime: '19:00',
            },
          ],
        });
      expect(putSchedulesRes.status).toBe(403);
      expect(putSchedulesRes.body.code).toBe('INSUFFICIENT_PERMISSION');
    }

    // PARENT & STUDENT allowed to read own classes (200) but blocked with 403 SCOPE_FORBIDDEN on unrelated class sessions
    for (const token of [parentToken, studentToken]) {
      const classesRes = await request(app.getHttpServer())
        .get('/api/v1/classes')
        .set('Authorization', `Bearer ${token}`);
      expect(classesRes.status).toBe(200);
      expect(Array.isArray(classesRes.body.items)).toBe(true);

      const sessionsIdorRes = await request(app.getHttpServer())
        .get(`/api/v1/classes/${sampleClassId}/sessions`)
        .set('Authorization', `Bearer ${token}`);
      expect(sessionsIdorRes.status).toBe(403);
      expect(sessionsIdorRes.body.code).toBe('SCOPE_FORBIDDEN');
    }
  });
});
