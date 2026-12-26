import { PrismaClient, DayOfWeek, SmsMessageType, SmsSendMode, AttendanceStatus } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { startOfLocalMonth, startOfNextLocalMonth } from '../src/common/utils/dates';

const prisma = new PrismaClient();

async function main() {
  const superEmail = process.env.SUPER_ADMIN_EMAIL ?? 'admin@student-saas.local';
  const superPassword = process.env.SUPER_ADMIN_PASSWORD ?? 'Admin@12345';
  await prisma.superAdminUser.upsert({
    where: { email: superEmail },
    create: { email: superEmail, passwordHash: await bcrypt.hash(superPassword, 10), fullName: 'إدارة المنصة' },
    update: {},
  });
  console.log('super admin ready: ' + superEmail);

  const email = 'demo@student-saas.local';
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    console.log('demo tenant already seeded');
    return;
  }

  const tenant = await prisma.tenant.create({ data: { name: 'سنتر النور - طنطا', status: 'TRIAL' } });
  await prisma.tenantSettings.create({ data: { tenantId: tenant.id } });
  const user = await prisma.user.create({
    data: {
      tenantId: tenant.id,
      email,
      passwordHash: await bcrypt.hash('Demo@12345', 10),
      fullName: 'أ. محمود السيد',
    },
  });
  await prisma.smsTypeSetting.createMany({
    data: [
      { tenantId: tenant.id, messageType: SmsMessageType.ABSENCE, mode: SmsSendMode.AUTOMATIC },
      { tenantId: tenant.id, messageType: SmsMessageType.LATE, mode: SmsSendMode.MANUAL },
      { tenantId: tenant.id, messageType: SmsMessageType.PAYMENT_REMINDER, mode: SmsSendMode.MANUAL },
      { tenantId: tenant.id, messageType: SmsMessageType.GENERAL_ANNOUNCEMENT, mode: SmsSendMode.MANUAL },
    ],
  });

  const groupA = await prisma.classGroup.create({
    data: {
      tenantId: tenant.id,
      name: 'الصف الثالث الثانوي',
      defaultMonthlyPrice: 350,
      sessionDays: {
        create: [
          { tenantId: tenant.id, dayOfWeek: DayOfWeek.SATURDAY },
          { tenantId: tenant.id, dayOfWeek: DayOfWeek.TUESDAY },
        ],
      },
    },
  });
  const groupB = await prisma.classGroup.create({
    data: {
      tenantId: tenant.id,
      name: 'الصف الثاني الثانوي',
      defaultMonthlyPrice: 300,
      sessionDays: { create: [{ tenantId: tenant.id, dayOfWeek: DayOfWeek.SUNDAY }] },
    },
  });

  const guardiansData = [
    { fullName: 'أحمد محمود', phone: '01011112222' },
    { fullName: 'سامي عبد الله', phone: '01022223333' },
    { fullName: 'منى حسن', phone: '01033334444' },
    { fullName: 'خالد فتحي', phone: '01044445555' },
    { fullName: 'إبراهيم رجب', phone: '01055556666' },
  ];
  const studentsData = [
    { fullName: 'يوسف أحمد', group: groupA.id, guardian: 0 },
    { fullName: 'مريم سامي', group: groupA.id, guardian: 1 },
    { fullName: 'عمر منى', group: groupA.id, guardian: 2 },
    { fullName: 'سلمى خالد', group: groupB.id, guardian: 3 },
    { fullName: 'زياد إبراهيم', group: groupB.id, guardian: 4 },
  ];

  const guardians: Array<{ id: string }> = [];
  for (const guardian of guardiansData) {
    guardians.push(
      await prisma.guardian.create({
        data: {
          tenantId: tenant.id,
          fullName: guardian.fullName,
          phones: { create: [{ tenantId: tenant.id, phoneNumber: guardian.phone, isPrimary: true, label: 'الأساسي' }] },
        },
      }),
    );
  }

  const students: Array<{ id: string; fullName: string }> = [];
  for (const student of studentsData) {
    students.push(
      await prisma.student.create({
        data: {
          tenantId: tenant.id,
          fullName: student.fullName,
          classGroupId: student.group,
          guardianId: guardians[student.guardian].id,
        },
      }),
    );
  }

  const category = await prisma.assessmentCategory.create({
    data: { tenantId: tenant.id, classGroupId: groupA.id, name: 'تقييم يومي', maxScore: 10, color: '#2563eb' },
  });
  const assessment = await prisma.assessment.create({
    data: { tenantId: tenant.id, categoryId: category.id, name: 'حصة 1' },
  });

  const now = new Date();
  const cycleStart = startOfLocalMonth(now);
  const cycleEnd = startOfNextLocalMonth(now);
  for (const student of students.slice(0, 3)) {
    await prisma.paymentRecord.create({
      data: {
        tenantId: tenant.id,
        studentId: student.id,
        amount: 350,
        cyclePeriodStart: cycleStart,
        cyclePeriodEnd: cycleEnd,
        markedByUserId: user.id,
      },
    });
  }

  await prisma.assessmentResult.create({
    data: { tenantId: tenant.id, assessmentId: assessment.id, studentId: students[0].id, score: 9 },
  });
  await prisma.note.create({
    data: {
      tenantId: tenant.id,
      studentId: students[0].id,
      authorUserId: user.id,
      content: 'مستوى ممتاز في الجبر',
    },
  });

  const session = await prisma.attendanceSession.create({
    data: {
      tenantId: tenant.id,
      classGroupId: groupA.id,
      sessionDate: new Date(Date.UTC(2026, 11, 20)),
      status: 'FINALIZED',
      finalizedAt: new Date(),
      finalizedByUserId: user.id,
    },
  });
  await prisma.attendanceRecord.createMany({
    data: [
      { tenantId: tenant.id, attendanceSessionId: session.id, studentId: students[0].id, status: AttendanceStatus.PRESENT, markedByUserId: user.id },
      { tenantId: tenant.id, attendanceSessionId: session.id, studentId: students[1].id, status: AttendanceStatus.ABSENT, markedByUserId: user.id },
      { tenantId: tenant.id, attendanceSessionId: session.id, studentId: students[2].id, status: AttendanceStatus.LATE, markedByUserId: user.id },
    ],
  });

  console.log('demo tenant ready: ' + email + ' / Demo@12345');
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
