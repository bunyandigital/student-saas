import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import { PrismaService } from '../src/prisma/prisma.service';

process.env.JWT_SECRET = process.env.JWT_SECRET ?? 'test-secret';
process.env.JWT_SUPER_SECRET = process.env.JWT_SUPER_SECRET ?? 'test-super-secret';
process.env.SMS_WORKER_ENABLED = 'false';
process.env.SUPER_ADMIN_EMAIL = 'super@test.local';
process.env.SUPER_ADMIN_PASSWORD = 'SuperTest123';

describe('Student SaaS API (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let api: () => any;

  let tokenA = '';
  let tokenB = '';
  let superToken = '';
  let groupAId = '';
  let studentAId = '';

  const date = '2026-12-26';

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();
    prisma = app.get(PrismaService);
    api = () => request(app.getHttpServer());

    await prisma.auditLog.deleteMany();
    await prisma.smsAttempt.deleteMany();
    await prisma.smsRequest.deleteMany();
    await prisma.smsTypeSetting.deleteMany();
    await prisma.attendanceRecord.deleteMany();
    await prisma.attendanceSession.deleteMany();
    await prisma.assessmentResult.deleteMany();
    await prisma.assessment.deleteMany();
    await prisma.assessmentCategory.deleteMany();
    await prisma.note.deleteMany();
    await prisma.paymentRecord.deleteMany();
    await prisma.billingRecord.deleteMany();
    await prisma.student.deleteMany();
    await prisma.guardianPhone.deleteMany();
    await prisma.guardian.deleteMany();
    await prisma.classGroupSessionDay.deleteMany();
    await prisma.classGroup.deleteMany();
    await prisma.user.deleteMany();
    await prisma.tenantSettings.deleteMany();
    await prisma.tenant.deleteMany();
    await prisma.superAdminUser.deleteMany();
  });

  afterAll(async () => {
    await app.close();
  });

  it('registers two tenants', async () => {
    const a = await api()
      .post('/api/v1/auth/register')
      .send({ tenantName: 'سنتر أ', email: 'a@test.local', password: 'Password123' })
      .expect(201);
    tokenA = a.body.accessToken;
    expect(a.body.tenant.status).toBe('TRIAL');

    const b = await api()
      .post('/api/v1/auth/register')
      .send({ tenantName: 'سنتر ب', email: 'b@test.local', password: 'Password123' })
      .expect(201);
    tokenB = b.body.accessToken;
    expect(tokenA).not.toBe(tokenB);
  });

  it('creates a class group and a student with an inline guardian', async () => {
    const group = await api()
      .post('/api/v1/class-groups')
      .set('Authorization', 'Bearer ' + tokenA)
      .send({ name: 'الثالث الثانوي', defaultMonthlyPrice: 350, sessionDays: ['SATURDAY'] })
      .expect(201);
    groupAId = group.body.id;

    const student = await api()
      .post('/api/v1/students')
      .set('Authorization', 'Bearer ' + tokenA)
      .send({
        fullName: 'يوسف أحمد',
        classGroupId: groupAId,
        guardian: { fullName: 'أحمد محمود', phones: [{ phoneNumber: '01011112222', isPrimary: true }] },
      })
      .expect(201);
    studentAId = student.body.id;
    expect(student.body.guardian.phones[0].phoneNumber).toBe('01011112222');
  });

  it('isolates tenants: B cannot read A student', async () => {
    await api().get('/api/v1/students/' + studentAId).set('Authorization', 'Bearer ' + tokenB).expect(404);
    const list = await api().get('/api/v1/students').set('Authorization', 'Bearer ' + tokenB).expect(200);
    expect(list.body.total).toBe(0);
    await api()
      .post('/api/v1/students')
      .set('Authorization', 'Bearer ' + tokenB)
      .send({ fullName: 'طالب ب', classGroupId: groupAId, guardian: { fullName: 'ولي أمر' } })
      .expect(404);
  });

  it('marks a student paid and reflects it in the payment list', async () => {
    await api()
      .post('/api/v1/payments')
      .set('Authorization', 'Bearer ' + tokenA)
      .send({ studentId: studentAId })
      .expect(201);

    const list = await api()
      .get('/api/v1/payments/students?status=paid')
      .set('Authorization', 'Bearer ' + tokenA)
      .expect(200);
    expect(list.body.total).toBe(1);
    expect(list.body.items[0].payment.amount).toBe('350');

    const summary = await api().get('/api/v1/payments/summary').set('Authorization', 'Bearer ' + tokenA).expect(200);
    expect(summary.body.paid).toBe(1);
    expect(summary.body.collected).toBe(350);
  });

  it('runs the attendance lifecycle: draft -> finalize -> sms -> reopen -> finalize', async () => {
    const opened = await api()
      .post('/api/v1/attendance/sessions')
      .set('Authorization', 'Bearer ' + tokenA)
      .send({ classGroupId: groupAId, date, confirmOffSchedule: true })
      .expect(201);
    const sessionId = opened.body.id;
    expect(opened.body.status).toBe('DRAFT');

    const again = await api()
      .post('/api/v1/attendance/sessions')
      .set('Authorization', 'Bearer ' + tokenA)
      .send({ classGroupId: groupAId, date, confirmOffSchedule: true })
      .expect(201);
    expect(again.body.id).toBe(sessionId);

    await api()
      .post('/api/v1/attendance/sessions/' + sessionId + '/mark')
      .set('Authorization', 'Bearer ' + tokenA)
      .send({ studentId: studentAId, status: 'ABSENT' })
      .expect(201);

    const finalized = await api()
      .post('/api/v1/attendance/sessions/' + sessionId + '/finalize')
      .set('Authorization', 'Bearer ' + tokenA)
      .send({})
      .expect(201);
    expect(finalized.body.status).toBe('FINALIZED');
    expect(finalized.body.summary.absent).toBe(1);
    expect(finalized.body.sms.queued).toBe(1);

    await api()
      .post('/api/v1/attendance/sessions/' + sessionId + '/mark')
      .set('Authorization', 'Bearer ' + tokenA)
      .send({ studentId: studentAId, status: 'PRESENT' })
      .expect(409);

    const worker = await api().post('/api/v1/sms/worker/run').set('Authorization', 'Bearer ' + tokenA).expect(201);
    expect(worker.body.sent).toBe(1);
    const sent = await api()
      .get('/api/v1/sms/requests?status=SENT')
      .set('Authorization', 'Bearer ' + tokenA)
      .expect(200);
    expect(sent.body.total).toBe(1);
    expect(sent.body.items[0].isTestMode).toBe(true);

    const reopened = await api()
      .post('/api/v1/attendance/sessions/' + sessionId + '/reopen')
      .set('Authorization', 'Bearer ' + tokenA)
      .send({ reason: 'تصحيح حالة الطالب' })
      .expect(201);
    expect(reopened.body.status).toBe('DRAFT');

    await api()
      .post('/api/v1/attendance/sessions/' + sessionId + '/mark')
      .set('Authorization', 'Bearer ' + tokenA)
      .send({ studentId: studentAId, status: 'PRESENT' })
      .expect(201);

    const refinalized = await api()
      .post('/api/v1/attendance/sessions/' + sessionId + '/finalize')
      .set('Authorization', 'Bearer ' + tokenA)
      .send({})
      .expect(201);
    expect(refinalized.body.summary.present).toBe(1);
    expect(refinalized.body.sms.queued).toBe(0);
  });

  it('blocks present for unpaid students when the tenant setting is on', async () => {
    await api()
      .patch('/api/v1/tenants/settings')
      .set('Authorization', 'Bearer ' + tokenA)
      .send({ blockAttendanceForUnpaidStudents: true })
      .expect(200);

    const other = await api()
      .post('/api/v1/students')
      .set('Authorization', 'Bearer ' + tokenA)
      .send({
        fullName: 'طالب غير مسدد',
        classGroupId: groupAId,
        guardian: { fullName: 'ولي أمر ثاني', phones: [{ phoneNumber: '01099998888', isPrimary: true }] },
      })
      .expect(201);

    const opened = await api()
      .post('/api/v1/attendance/sessions')
      .set('Authorization', 'Bearer ' + tokenA)
      .send({ classGroupId: groupAId, date: '2026-12-27', confirmOffSchedule: true })
      .expect(201);

    const blocked = await api()
      .post('/api/v1/attendance/sessions/' + opened.body.id + '/mark')
      .set('Authorization', 'Bearer ' + tokenA)
      .send({ studentId: other.body.id, status: 'PRESENT' })
      .expect(409);
    expect(blocked.body.code).toBe('UNPAID_CANNOT_BE_PRESENT');

    await api()
      .post('/api/v1/attendance/sessions/' + opened.body.id + '/mark')
      .set('Authorization', 'Bearer ' + tokenA)
      .send({ studentId: other.body.id, status: 'ABSENT' })
      .expect(201);
  });

  it('computes the tenant billing state and lets a super admin confirm a period', async () => {
    const overview = await api().get('/api/v1/billing/overview').set('Authorization', 'Bearer ' + tokenA).expect(200);
    expect(overview.body.status).toBe('TRIAL');
    expect(overview.body.pricePerStudent).toBe(1);

    const admin = await prisma.superAdminUser.create({
      data: {
        email: process.env.SUPER_ADMIN_EMAIL as string,
        passwordHash: require('bcryptjs').hashSync(process.env.SUPER_ADMIN_PASSWORD as string, 4),
        fullName: 'Super',
      },
    });
    const login = await api()
      .post('/api/v1/auth/super/login')
      .send({ email: process.env.SUPER_ADMIN_EMAIL, password: process.env.SUPER_ADMIN_PASSWORD })
      .expect(201);
    superToken = login.body.accessToken;
    expect(admin.id).toBeTruthy();

    const stats = await api().get('/api/v1/super-admin/stats').set('Authorization', 'Bearer ' + superToken).expect(200);
    expect(stats.body.tenants).toBe(2);

    await api().get('/api/v1/super-admin/stats').set('Authorization', 'Bearer ' + tokenA).expect(403);
    await api().get('/api/v1/students').set('Authorization', 'Bearer ' + superToken).expect(403);
  });

  it('records an audit trail for sensitive changes', async () => {
    const logs = await api()
      .get('/api/v1/audit-logs?entityType=ATTENDANCE_SESSION')
      .set('Authorization', 'Bearer ' + tokenA)
      .expect(200);
    const actions = logs.body.map((entry: { action: string }) => entry.action);
    expect(actions).toContain('FINALIZED');
    expect(actions).toContain('REOPENED');
  });

  it('blocks archiving a guardian who still has an active student', async () => {
    const student = await api()
      .post('/api/v1/students')
      .set('Authorization', 'Bearer ' + tokenA)
      .send({
        fullName: 'طالب مرتبط',
        classGroupId: groupAId,
        guardian: { fullName: 'ولي أمر مرتبط', phones: [{ phoneNumber: '01077776666', isPrimary: true }] },
      })
      .expect(201);

    const guardianId = student.body.guardian.id;
    const blocked = await api()
      .post('/api/v1/guardians/' + guardianId + '/archive')
      .set('Authorization', 'Bearer ' + tokenA)
      .send({})
      .expect(409);
    expect(blocked.body.message).toContain('طالب نشط');

    await api()
      .post('/api/v1/students/' + student.body.id + '/archive')
      .set('Authorization', 'Bearer ' + tokenA)
      .send({})
      .expect(201);

    await api()
      .post('/api/v1/guardians/' + guardianId + '/archive')
      .set('Authorization', 'Bearer ' + tokenA)
      .send({})
      .expect(201);
  });

  it('rejects an assessment score above the category maximum', async () => {
    const category = await api()
      .post('/api/v1/assessment-categories')
      .set('Authorization', 'Bearer ' + tokenA)
      .send({ classGroupId: groupAId, name: 'واجب', maxScore: 5 })
      .expect(201);

    const assessment = await api()
      .post('/api/v1/assessments')
      .set('Authorization', 'Bearer ' + tokenA)
      .send({ categoryId: category.body.id, name: 'واجب 1' })
      .expect(201);

    const rejected = await api()
      .post('/api/v1/assessments/' + assessment.body.id + '/results')
      .set('Authorization', 'Bearer ' + tokenA)
      .send({ results: [{ studentId: studentAId, score: 9 }] })
      .expect(400);
    expect(rejected.body.message).toContain('5');

    const accepted = await api()
      .post('/api/v1/assessments/' + assessment.body.id + '/results')
      .set('Authorization', 'Bearer ' + tokenA)
      .send({ results: [{ studentId: studentAId, score: 4.5 }] })
      .expect(201);
    expect(accepted.body.results.length).toBe(1);

    const stats = await api()
      .get('/api/v1/students/' + studentAId + '/assessment-stats')
      .set('Authorization', 'Bearer ' + tokenA)
      .expect(200);
    expect(stats.body.totalResults).toBe(1);
  });

  it('records NO_RECIPIENT for a student without a guardian phone and still finalizes', async () => {
    const student = await api()
      .post('/api/v1/students')
      .set('Authorization', 'Bearer ' + tokenA)
      .send({
        fullName: 'طالب بدون رقم',
        classGroupId: groupAId,
        guardian: { fullName: 'ولي أمر بدون رقم', phones: [] },
      })
      .expect(201);

    const opened = await api()
      .post('/api/v1/attendance/sessions')
      .set('Authorization', 'Bearer ' + tokenA)
      .send({ classGroupId: groupAId, date: '2026-12-28', confirmOffSchedule: true })
      .expect(201);

    await api()
      .post('/api/v1/attendance/sessions/' + opened.body.id + '/mark')
      .set('Authorization', 'Bearer ' + tokenA)
      .send({ studentId: student.body.id, status: 'ABSENT' })
      .expect(201);

    const finalized = await api()
      .post('/api/v1/attendance/sessions/' + opened.body.id + '/finalize')
      .set('Authorization', 'Bearer ' + tokenA)
      .send({ markMissingAsAbsent: true })
      .expect(201);
    expect(finalized.body.status).toBe('FINALIZED');
    expect(finalized.body.sms.noRecipient).toBeGreaterThanOrEqual(1);

    const list = await api()
      .get('/api/v1/sms/requests?status=NO_RECIPIENT')
      .set('Authorization', 'Bearer ' + tokenA)
      .expect(200);
    expect(list.body.total).toBeGreaterThanOrEqual(1);
  });

  it('refuses new students in an archived group and supports restore', async () => {
    const group = await api()
      .post('/api/v1/class-groups')
      .set('Authorization', 'Bearer ' + tokenA)
      .send({ name: 'مجموعة مؤقتة', defaultMonthlyPrice: 200, sessionDays: ['MONDAY'] })
      .expect(201);

    await api()
      .post('/api/v1/class-groups/' + group.body.id + '/archive')
      .set('Authorization', 'Bearer ' + tokenA)
      .send({})
      .expect(201);

    const blocked = await api()
      .post('/api/v1/students')
      .set('Authorization', 'Bearer ' + tokenA)
      .send({ fullName: 'طالب جديد', classGroupId: group.body.id, guardian: { fullName: 'ولي أمر' } })
      .expect(409);
    expect(blocked.body.message).toContain('مؤرشفة');

    await api()
      .post('/api/v1/class-groups/' + group.body.id + '/restore')
      .set('Authorization', 'Bearer ' + tokenA)
      .send({})
      .expect(201);

    await api()
      .post('/api/v1/students')
      .set('Authorization', 'Bearer ' + tokenA)
      .send({ fullName: 'طالب جديد', classGroupId: group.body.id, guardian: { fullName: 'ولي أمر' } })
      .expect(201);
  });

  it('rate limits repeated login attempts for the same email', async () => {
    const email = 'brute-force@test.local';
    const statuses: number[] = [];

    for (let attempt = 0; attempt < 11; attempt += 1) {
      const response = await api().post('/api/v1/auth/login').send({ email, password: 'wrong-password' });
      statuses.push(response.status);
    }

    expect(statuses.slice(0, 10).every((status) => status === 401)).toBe(true);
    expect(statuses[10]).toBe(429);
  });
});
