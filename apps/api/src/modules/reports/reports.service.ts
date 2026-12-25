import { Injectable, NotFoundException } from '@nestjs/common';
import { parseIsoDate, toCivil, toIsoDate } from '../../common/utils/dates';
import { PrismaService } from '../../prisma/prisma.service';
import { PaymentsService } from '../payments/payments.service';
import { SmsService } from '../sms/sms.service';
import { TenantsService } from '../tenants/tenants.service';

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly payments: PaymentsService,
    private readonly sms: SmsService,
    private readonly tenants: TenantsService,
  ) {}

  async dashboard(tenantId: string) {
    const today = toCivil(new Date());
    const [students, groups, guardians, todaySessions, subscription, paymentsSummary, smsStats, recentAudit] =
      await Promise.all([
        this.prisma.student.count({ where: { tenantId, archivedAt: null } }),
        this.prisma.classGroup.count({ where: { tenantId, archivedAt: null } }),
        this.prisma.guardian.count({ where: { tenantId, archivedAt: null } }),
        this.prisma.attendanceSession.findMany({
          where: { tenantId, sessionDate: today },
          include: { records: { select: { status: true } }, classGroup: { select: { name: true } } },
        }),
        this.tenants.getSubscriptionState(tenantId),
        this.payments.summary(tenantId),
        this.sms.stats(tenantId),
        this.prisma.auditLog.findMany({
          where: { tenantId },
          orderBy: { createdAt: 'desc' },
          take: 10,
          include: { user: { select: { fullName: true, email: true } } },
        }),
      ]);

    const todaySummary = todaySessions.reduce(
      (accumulator, session) => {
        session.records.forEach((record) => {
          if (record.status === 'PRESENT') accumulator.present += 1;
          if (record.status === 'ABSENT') accumulator.absent += 1;
          if (record.status === 'LATE') accumulator.late += 1;
        });
        if (session.status === 'FINALIZED') accumulator.finalized += 1;
        return accumulator;
      },
      { present: 0, absent: 0, late: 0, finalized: 0 },
    );

    return {
      date: toIsoDate(today),
      students,
      groups,
      guardians,
      payments: paymentsSummary,
      sms: smsStats,
      subscription: {
        status: subscription.status,
        trialEndsAt: subscription.trialEndsAt,
        dueDate: subscription.dueDate,
        daysUntilDue: subscription.daysUntilDue,
        canWrite: subscription.canWrite,
        billingRecord: subscription.billingRecord,
      },
      today: {
        sessions: todaySessions.length,
        finalized: todaySummary.finalized,
        present: todaySummary.present,
        absent: todaySummary.absent,
        late: todaySummary.late,
        groups: todaySessions.map((session) => ({
          sessionId: session.id,
          group: session.classGroup.name,
          status: session.status,
          records: session.records.length,
        })),
      },
      recentActivity: recentAudit.map((entry) => ({
        id: entry.id,
        action: entry.action,
        entityType: entry.entityType,
        createdAt: entry.createdAt,
        user: entry.user?.fullName ?? entry.user?.email ?? null,
      })),
    };
  }

  async attendanceReport(tenantId: string, query: { from?: string; to?: string; classGroupId?: string }) {
    const to = query.to ? parseIsoDate(query.to) : toCivil(new Date());
    const from = query.from ? parseIsoDate(query.from) : new Date(to.getTime() - 29 * 86400000);

    const sessions = await this.prisma.attendanceSession.findMany({
      where: {
        tenantId,
        sessionDate: { gte: from, lte: to },
        ...(query.classGroupId ? { classGroupId: query.classGroupId } : {}),
      },
      include: {
        classGroup: { select: { id: true, name: true } },
        records: { select: { status: true, studentId: true } },
      },
      orderBy: { sessionDate: 'desc' },
    });

    const byGroup = new Map<
      string,
      { classGroupId: string; name: string; sessions: number; present: number; absent: number; late: number }
    >();

    sessions.forEach((session) => {
      const entry = byGroup.get(session.classGroupId) ?? {
        classGroupId: session.classGroupId,
        name: session.classGroup.name,
        sessions: 0,
        present: 0,
        absent: 0,
        late: 0,
      };
      entry.sessions += 1;
      session.records.forEach((record) => {
        if (record.status === 'PRESENT') entry.present += 1;
        if (record.status === 'ABSENT') entry.absent += 1;
        if (record.status === 'LATE') entry.late += 1;
      });
      byGroup.set(session.classGroupId, entry);
    });

    return {
      from: toIsoDate(from),
      to: toIsoDate(to),
      sessions: sessions.length,
      groups: Array.from(byGroup.values()),
      daily: sessions.map((session) => ({
        sessionId: session.id,
        date: toIsoDate(session.sessionDate),
        group: session.classGroup.name,
        status: session.status,
        present: session.records.filter((record) => record.status === 'PRESENT').length,
        absent: session.records.filter((record) => record.status === 'ABSENT').length,
        late: session.records.filter((record) => record.status === 'LATE').length,
      })),
    };
  }

  async paymentsReport(tenantId: string, query: { from?: string; to?: string }) {
    const to = query.to ? parseIsoDate(query.to) : toCivil(new Date());
    const from = query.from ? parseIsoDate(query.from) : new Date(to.getTime() - 29 * 86400000);

    const records = await this.prisma.paymentRecord.findMany({
      where: { tenantId, cyclePeriodStart: { gte: from, lte: new Date(to.getTime() + 86400000) } },
      include: {
        student: { select: { id: true, fullName: true, classGroup: { select: { name: true } } } },
        markedByUser: { select: { fullName: true, email: true } },
      },
      orderBy: { cyclePeriodStart: 'desc' },
    });

    const total = records.reduce((sum, record) => sum + Number(record.amount), 0);
    return {
      from: toIsoDate(from),
      to: toIsoDate(to),
      count: records.length,
      total: Number(total.toFixed(2)),
      records: records.map((record) => ({
        id: record.id,
        student: record.student.fullName,
        group: record.student.classGroup.name,
        amount: record.amount.toString(),
        cyclePeriodStart: record.cyclePeriodStart,
        paidAt: record.createdAt,
        markedBy: record.markedByUser?.fullName ?? record.markedByUser?.email ?? null,
      })),
    };
  }

  async studentTimeline(tenantId: string, studentId: string) {
    const student = await this.prisma.student.findFirst({
      where: { id: studentId, tenantId },
      include: { classGroup: { select: { name: true } }, guardian: { include: { phones: true } } },
    });
    if (!student) throw new NotFoundException('الطالب غير موجود');

    const [attendance, results, notes, payments] = await Promise.all([
      this.prisma.attendanceRecord.findMany({
        where: { tenantId, studentId },
        include: { attendanceSession: { include: { classGroup: { select: { name: true } } } } },
      }),
      this.prisma.assessmentResult.findMany({
        where: { tenantId, studentId, archivedAt: null },
        include: { assessment: { include: { category: { select: { name: true, maxScore: true } } } } },
      }),
      this.prisma.note.findMany({
        where: { tenantId, studentId },
        include: { authorUser: { select: { fullName: true } } },
      }),
      this.prisma.paymentRecord.findMany({ where: { tenantId, studentId } }),
    ]);

    const events = [
      ...attendance.map((record) => ({
        type: 'ATTENDANCE',
        at: record.attendanceSession.sessionDate,
        title: 'حضور: ' + record.status,
        detail: record.attendanceSession.classGroup.name,
        status: record.status,
      })),
      ...results.map((result) => ({
        type: 'ASSESSMENT',
        at: result.assessment.assessmentDate ?? result.createdAt,
        title: result.assessment.name + ' (' + result.assessment.category.name + ')',
        detail: result.score.toString() + ' / ' + result.assessment.category.maxScore.toString(),
        status: null,
      })),
      ...notes.map((note) => ({ type: 'NOTE', at: note.createdAt, title: 'ملاحظة', detail: note.content, status: null })),
      ...payments.map((payment) => ({
        type: 'PAYMENT',
        at: payment.createdAt,
        title: 'دفعة مسجلة',
        detail: payment.amount.toString() + ' ج.م',
        status: null,
      })),
    ].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());

    return {
      student: {
        id: student.id,
        fullName: student.fullName,
        classGroup: student.classGroup.name,
        guardian: student.guardian?.fullName ?? null,
        phones: student.guardian?.phones.map((phone) => phone.phoneNumber) ?? [],
        archivedAt: student.archivedAt,
      },
      events: events.slice(0, 200),
      counts: {
        attendance: attendance.length,
        assessments: results.length,
        notes: notes.length,
        payments: payments.length,
      },
    };
  }
}
