import * as fs from 'fs';
import * as path from 'path';
import * as bcrypt from 'bcryptjs';
import { BillingCycle, PrismaClient, RecordStatus } from '@prisma/client';

const prisma = new PrismaClient();

interface SeedCatalog {
  branches: Array<{ code: string; name: string; address?: string; status: string }>;
  roles: Array<{ code: string; name: string }>;
  system_settings: Array<{
    key: string;
    value: string;
    value_type: string;
    description?: string;
  }>;
  belt_ranks: Array<{
    code: string;
    name: string;
    sort_order: number;
    color_hex: string;
  }>;
  tuition_plans_sample: Array<{
    code: string;
    name: string;
    billing_cycle: string;
    price_vnd: number;
    is_active: boolean;
  }>;
}

async function main() {
  const catalogPath = path.resolve(__dirname, '../../data/seed-catalog.json');
  const raw = fs.readFileSync(catalogPath, 'utf-8');
  const catalog = JSON.parse(raw) as SeedCatalog;

  let defaultBranchId: string | null = null;
  for (const branch of catalog.branches) {
    const saved = await prisma.branch.upsert({
      where: { code: branch.code },
      update: { name: branch.name, address: branch.address },
      create: {
        code: branch.code,
        name: branch.name,
        address: branch.address,
        status: branch.status === 'inactive' ? RecordStatus.inactive : RecordStatus.active,
      },
    });
    if (!defaultBranchId) {
      defaultBranchId = saved.id;
    }
  }

  for (const role of catalog.roles) {
    await prisma.role.upsert({
      where: { code: role.code },
      update: { name: role.name },
      create: { code: role.code, name: role.name },
    });
  }

  for (const setting of catalog.system_settings) {
    const existing = await prisma.systemSetting.findFirst({
      where: { branchId: null, key: setting.key },
    });
    if (!existing) {
      await prisma.systemSetting.create({
        data: {
          branchId: null,
          key: setting.key,
          value: setting.value,
          valueType: setting.value_type,
          description: setting.description,
        },
      });
    }
  }

  for (const belt of catalog.belt_ranks) {
    await prisma.beltRank.upsert({
      where: { code: belt.code },
      update: { name: belt.name, sortOrder: belt.sort_order, colorHex: belt.color_hex },
      create: {
        code: belt.code,
        name: belt.name,
        sortOrder: belt.sort_order,
        colorHex: belt.color_hex,
      },
    });
  }

  if (defaultBranchId) {
    for (const plan of catalog.tuition_plans_sample) {
      await prisma.tuitionPlan.upsert({
        where: { code: plan.code },
        update: {
          name: plan.name,
          priceVnd: BigInt(plan.price_vnd),
          isActive: plan.is_active,
        },
        create: {
          branchId: defaultBranchId,
          code: plan.code,
          name: plan.name,
          billingCycle: plan.billing_cycle as BillingCycle,
          priceVnd: BigInt(plan.price_vnd),
          isActive: plan.is_active,
        },
      });
    }
  }

  if (process.env.NODE_ENV !== 'production') {
    const adminRole = await prisma.role.findUnique({ where: { code: 'ADMIN' } });
    if (adminRole) {
      const devAdminEmail = 'admin@taekwondo.local';
      const existingAdmin = await prisma.user.findUnique({
        where: { email: devAdminEmail },
      });
      if (!existingAdmin) {
        const passwordHash = await bcrypt.hash('Admin@123456', 12);
        await prisma.user.create({
          data: {
            fullName: 'Quản trị viên CLB (Dev)',
            email: devAdminEmail,
            phone: '0900000001',
            passwordHash,
            userRoles: {
              create: [{ roleId: adminRole.id, branchId: defaultBranchId }],
            },
          },
        });
      }
    }

    const instructorRole = await prisma.role.findUnique({
      where: { code: 'INSTRUCTOR' },
    });
    const blackBelt = await prisma.beltRank.findUnique({
      where: { code: 'BLACK_3DAN' },
    });
    if (instructorRole && defaultBranchId) {
      const devHlvEmail = 'hlv@taekwondo.local';
      let hlvUser = await prisma.user.findUnique({
        where: { email: devHlvEmail },
      });
      if (!hlvUser) {
        const passwordHash = await bcrypt.hash('Instructor@123', 12);
        hlvUser = await prisma.user.create({
          data: {
            fullName: 'HLV Nguyễn Hoàng Nam (Dev)',
            email: devHlvEmail,
            phone: '0900000002',
            passwordHash,
            userRoles: {
              create: [{ roleId: instructorRole.id, branchId: defaultBranchId }],
            },
          },
        });
      }
      const existingInstructor = await prisma.instructor.findUnique({
        where: { userId: hlvUser.id },
      });
      if (!existingInstructor) {
        await prisma.instructor.create({
          data: {
            branchId: defaultBranchId,
            userId: hlvUser.id,
            beltRankId: blackBelt?.id ?? null,
            certificates: ['HLV Quốc gia Taekwondo'],
          },
        });
      }
    }
  }

  console.log('Seed catalog completed successfully.');
}

main()
  .catch((error) => {
    console.error('Seed failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
