import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PaymentRecord, Prisma, TenantSettings } from '@prisma/client';
import { AUDIT_ACTIONS, AuditService } from '../audit/audit.service';
import { computeBillingPeriod } from '../../common/utils/billing-period';
import { addMonths, startOfLocalMonth, startOfNextLocalMonth } from '../../common/utils/dates';
import { paginated, resolvePagination } from '../../common/utils/pagination';
import { PrismaService } from '../../prisma/prisma.service';
import { TenantsService } from '../tenants/tenants.service';
import { MarkPaidDto } from './dto/mark-paid.dto';

export interface StudentCycle {
  start: Date;
  end: Date;
}

@Injectable()
export class PaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly tenants: TenantsService,
    private readonly audit: AuditService,
  ) {}

  private get timezone(): string {
    return this.config.get<string>('business.timezone') ?? 'Africa/Cairo';
  }

  computeStudentCycle(createdAt: Date, settings: TenantSettings, now: Date = new Date()): StudentCycle {
    if (settings.studentBillingCycleType === 'CALENDAR_MONTH') {
      return {
        start: startOfLocalMonth(now, this.timezone),
        end: startOfNextLocalMonth(now, this.timezone),
      };
    }
    const { periodStart, periodEnd } = computeBillingPeriod(createdAt, now, this.timezone);
    return { start: periodStart, end: periodEnd };
  }

  async getCurrentCycle(tenantId: string, studentId: string): Promise<StudentCycle> {
    const [student, settings] = await Promise.all([
      this.prisma.student.findFirst({ where: { id: studentId, tenantId } }),
      this.tenants.getSettings(tenantId),
    ]);
    if (!student) throw new NotFoundException('الطالب غير موجود');
    return this.computeStudentCycle(student.createdAt, settings);
  }

  async markPaid(tenantId: string, userId: string, dto: MarkPaidDto): Promise<PaymentRecord & { cycle: StudentCycle }> {
    await this.tenants.assertWritable(tenantId);

    const student = await this.prisma.student.findFirst({
      where: { id: dto.studentId, tenantId },
      include: { classGroup: true },
    });
    if (!student) throw new NotFoundException('الطالب غير موجود');
    if (student.archivedAt) throw new BadRequestException('الطالب مؤرشف. أعد تفعيله قبل تسجيل الدفع');

    const settings = await this.tenants.getSettings(tenantId);
    const currentCycle = this.computeStudentCycle(student.createdAt, settings);
    const cycle = dto.cyclePeriodStart
      ? { start: new Date(dto.cyclePeriodStart), end: addMonths(new Date(dto.cyclePeriodStart), 1) }
      : currentCycle;

    const amount = dto.amount ?? Number(student.classGroup.defaultMonthlyPrice);

    const existing = await this.prisma.paymentRecord.findUnique({
      where: { studentId_cyclePeriodStart: { studentId: student.id, cyclePeriodStart: cycle.start } },
    });

    const record = await this.prisma.paymentRecord.upsert({
      where: { studentId_cyclePeriodStart: { studentId: student.id, cyclePeriodStart: cycle.start } },
      create: {
        tenantId,
        studentId: student.id,
        amount: new Prisma.Decimal(amount),
        cyclePeriodStart: cycle.start,
        cyclePeriodEnd: cycle.end,
        markedByUserId: userId,
      },
      update: {
        amount: new Prisma.Decimal(amount),
        cyclePeriodEnd: cycle.end,
        markedByUserId: userId,
      },
    });

    await this.audit.log({
      tenantId,
      userId,
      entityType: 'PAYMENT_RECORD',
      entityId: record.id,
      action: AUDIT_ACTIONS.MARKED_PAID,
      oldValue: existing ? { amount: existing.amount.toString(), cyclePeriodStart: existing.cyclePeriodStart } : null,
      newValue: {
        amount: record.amount.toString(),
        cyclePeriodStart: record.cyclePeriodStart,
        cyclePeriodEnd: record.cyclePeriodEnd,
      },
      reason: dto.note ?? null,
    });

    return { ...record, cycle };
  }

  async history(tenantId: string, studentId: string) {
    const student = await this.prisma.student.findFirst({ where: { id: studentId, tenantId } });
    if (!student) throw new NotFoundException('الطالب غير موجود');
    return this.prisma.paymentRecord.findMany({
      where: { tenantId, studentId },
      orderBy: { cyclePeriodStart: 'desc' },
      include: { markedByUser: { select: { id: true, fullName: true, email: true } } },
    });
  }

  async getPaidMap(
    tenantId: string,
    students: Array<{ id: string; createdAt: Date }>,
    at: Date = new Date(),
  ): Promise<Map<string, boolean>> {
    const result = new Map<string, boolean>();
    if (students.length === 0) return result;

    const settings = await this.tenants.getSettings(tenantId);
    const cycles = new Map<string, StudentCycle>();
    students.forEach((student) => {
      cycles.set(student.id, this.computeStudentCycle(student.createdAt, settings, at));
    });

    const starts = Array.from(new Set(Array.from(cycles.values()).map((cycle) => cycle.start.getTime()))).map(
      (value) => new Date(value),
    );
    const records = await this.prisma.paymentRecord.findMany({
      where: { tenantId, cyclePeriodStart: { in: starts } },
      select: { studentId: true, cyclePeriodStart: true },
    });
    const paidKeys = new Set(records.map((record) => record.studentId + ':' + record.cyclePeriodStart.getTime()));

    students.forEach((student) => {
      const cycle = cycles.get(student.id) as StudentCycle;
      result.set(student.id, paidKeys.has(student.id + ':' + cycle.start.getTime()));
    });
    return result;
  }

  async isStudentPaidInCycle(tenantId: string, studentId: string, at: Date = new Date()): Promise<boolean> {
    const student = await this.prisma.student.findFirst({ where: { id: studentId, tenantId } });
    if (!student) throw new NotFoundException('الطالب غير موجود');
    const settings = await this.tenants.getSettings(tenantId);
    const cycle = this.computeStudentCycle(student.createdAt, settings, at);
    const record = await this.prisma.paymentRecord.findUnique({
      where: { studentId_cyclePeriodStart: { studentId, cyclePeriodStart: cycle.start } },
    });
    return Boolean(record);
  }

  async countActiveStudentsForPeriod(tenantId: string, periodStart: Date, periodEnd: Date): Promise<number> {
    const rows = await this.prisma.paymentRecord.findMany({
      where: { tenantId, cyclePeriodStart: { gte: periodStart, lt: periodEnd } },
      select: { studentId: true },
      distinct: ['studentId'],
    });
    return rows.length;
  }

  async listStudentsWithStatus(
    tenantId: string,
    query: { status?: 'paid' | 'unpaid' | 'all'; classGroupId?: string; search?: string; page?: string; limit?: string },
    now: Date = new Date(),
  ) {
    const { page, limit, skip, take } = resolvePagination(query, 50);
    const settings = await this.tenants.getSettings(tenantId);
    const status = query.status ?? 'all';

    const baseWhere: Prisma.StudentWhereInput = {
      tenantId,
      archivedAt: null,
      ...(query.classGroupId ? { classGroupId: query.classGroupId } : {}),
      ...(query.search ? { fullName: { contains: query.search, mode: 'insensitive' } } : {}),
    };

    if (settings.studentBillingCycleType === 'CALENDAR_MONTH') {
      const cycle = this.computeStudentCycle(now, settings, now);
      const where: Prisma.StudentWhereInput = {
        ...baseWhere,
        ...(status === 'paid' ? { paymentRecords: { some: { cyclePeriodStart: cycle.start } } } : {}),
        ...(status === 'unpaid' ? { paymentRecords: { none: { cyclePeriodStart: cycle.start } } } : {}),
      };

      const [items, total] = await this.prisma.$transaction([
        this.prisma.student.findMany({
          where,
          include: {
            classGroup: { select: { id: true, name: true, defaultMonthlyPrice: true } },
            guardian: { select: { id: true, fullName: true, phones: { where: { archivedAt: null } } } },
            paymentRecords: { where: { cyclePeriodStart: cycle.start }, take: 1 },
          },
          orderBy: { fullName: 'asc' },
          skip,
          take,
        }),
        this.prisma.student.count({ where }),
      ]);

      const enriched = items.map((student) => {
        const record = student.paymentRecords[0];
        const { paymentRecords, ...rest } = student;
        return {
          ...rest,
          cycle,
          paymentStatus: record ? 'PAID' : 'PENDING',
          payment: record ? { id: record.id, amount: record.amount.toString(), paidAt: record.createdAt } : null,
        };
      });
      return paginated(enriched, total, page, limit);
    }

    const students = await this.prisma.student.findMany({
      where: baseWhere,
      include: {
        classGroup: { select: { id: true, name: true, defaultMonthlyPrice: true } },
        guardian: { select: { id: true, fullName: true, phones: { where: { archivedAt: null } } } },
      },
      orderBy: { fullName: 'asc' },
    });

    const cycles = students.map((student) => this.computeStudentCycle(student.createdAt, settings, now));
    const starts = Array.from(new Set(cycles.map((cycle) => cycle.start.getTime()))).map((value) => new Date(value));
    const records = starts.length
      ? await this.prisma.paymentRecord.findMany({ where: { tenantId, cyclePeriodStart: { in: starts } } })
      : [];
    const recordByKey = new Map(
      records.map((record) => [record.studentId + ':' + record.cyclePeriodStart.getTime(), record]),
    );

    const enriched = students.map((student, index) => {
      const cycle = cycles[index];
      const record = recordByKey.get(student.id + ':' + cycle.start.getTime());
      return {
        ...student,
        cycle,
        paymentStatus: record ? 'PAID' : 'PENDING',
        payment: record ? { id: record.id, amount: record.amount.toString(), paidAt: record.createdAt } : null,
      };
    });

    const filtered =
      status === 'all'
        ? enriched
        : enriched.filter((student) =>
            status === 'paid' ? student.paymentStatus === 'PAID' : student.paymentStatus === 'PENDING',
          );

    return paginated(filtered.slice(skip, skip + take), filtered.length, page, limit);
  }

  async summary(tenantId: string, now: Date = new Date()) {
    const settings = await this.tenants.getSettings(tenantId);

    if (settings.studentBillingCycleType === 'CALENDAR_MONTH') {
      const cycle = this.computeStudentCycle(now, settings, now);
      const [students, paidStudents, collected] = await this.prisma.$transaction([
        this.prisma.student.findMany({
          where: { tenantId, archivedAt: null },
          select: { classGroup: { select: { defaultMonthlyPrice: true } } },
        }),
        this.prisma.student.count({
          where: { tenantId, archivedAt: null, paymentRecords: { some: { cyclePeriodStart: cycle.start } } },
        }),
        this.prisma.paymentRecord.aggregate({
          where: { tenantId, cyclePeriodStart: cycle.start },
          _sum: { amount: true },
        }),
      ]);
      const expected = students.reduce((sum, student) => sum + Number(student.classGroup.defaultMonthlyPrice), 0);
      const collectedValue = Number(collected._sum.amount ?? 0);
      return {
        students: students.length,
        paid: paidStudents,
        unpaid: students.length - paidStudents,
        expected: Number(expected.toFixed(2)),
        collected: Number(collectedValue.toFixed(2)),
        outstanding: Number((expected - collectedValue).toFixed(2)),
        cycleType: settings.studentBillingCycleType,
      };
    }

    const students = await this.prisma.student.findMany({
      where: { tenantId, archivedAt: null },
      include: { classGroup: { select: { defaultMonthlyPrice: true } } },
    });
    const cycles = students.map((student) => this.computeStudentCycle(student.createdAt, settings, now));
    const starts = Array.from(new Set(cycles.map((cycle) => cycle.start.getTime()))).map((value) => new Date(value));
    const records = starts.length
      ? await this.prisma.paymentRecord.findMany({ where: { tenantId, cyclePeriodStart: { in: starts } } })
      : [];
    const recordByKey = new Map(
      records.map((record) => [record.studentId + ':' + record.cyclePeriodStart.getTime(), record]),
    );

    let paid = 0;
    let expected = 0;
    let collected = 0;
    students.forEach((student, index) => {
      const price = Number(student.classGroup.defaultMonthlyPrice);
      expected += price;
      const record = recordByKey.get(student.id + ':' + cycles[index].start.getTime());
      if (record) {
        paid += 1;
        collected += Number(record.amount);
      }
    });

    return {
      students: students.length,
      paid,
      unpaid: students.length - paid,
      expected: Number(expected.toFixed(2)),
      collected: Number(collected.toFixed(2)),
      outstanding: Number((expected - collected).toFixed(2)),
      cycleType: settings.studentBillingCycleType,
    };
  }
}
