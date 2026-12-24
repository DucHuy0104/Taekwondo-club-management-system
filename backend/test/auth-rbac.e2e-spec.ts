import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcryptjs';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { GlobalHttpExceptionFilter } from '../src/common/filters/http-exception.filter';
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
  const auditStore: Array<Record<string, unknown>> = [];

  beforeAll(async () => {
    const adminHash = await bcrypt.hash('Admin@123456', 4);
    const instHash = await bcrypt.hash('Inst@123456', 4);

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

    const usersById = new Map<string, MockUserRecord>([
      [adminUser.id, adminUser],
      [instructorUser.id, instructorUser],
    ]);

    const mockPrisma = {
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
    expect(usersRes.body.items).toHaveLength(2);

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
  });
});
