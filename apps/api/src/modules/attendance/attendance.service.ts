import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { AttendanceRecord, AttendanceSession, AttendanceStatus, Prisma } from '@prisma/client';
import { AUDIT_ACTIONS, AuditService } from '../audit/audit.service';
import { addDays, localWeekdayName, parseIsoDate, toCivil, toIsoDate } from '../../common/utils/dates';
import { paginated, resolvePagination } from '../../common/utils/pagination';
import { PrismaService } from '../../prisma/prisma.service';
import { PaymentsService } from '../payments/payments.service';
import { SmsService } from '../sms/sms.service';
import { TenantsService } from '../tenants/tenants.service';
import {
  FinalizeSessionDto,
  MarkAttendanceDto,
  OpenSessionDto,
  ReopenSessionDto,
} from './dto/attendance.dto';

@Injectable()
export class AttendanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenants: TenantsService,
    private readonly payments: PaymentsService,
    private readonly sms: SmsService,
    private readonly audit: AuditService,
  ) {}

  /**
   * One session per (class group, day) — PRD 5.4 duplicate prevention.
   * Opening again returns the existing session instead of creating a duplicate.
   */
  async openSession(tenantId: string, userId: string, dto: OpenSessionDto) {
    await this.tenants.assertWritable(tenantId);
    const group = await this.prisma.classGroup.findFirst({
      where: { id: dto.classGroupId, tenantId },
      include: { sessionDays: true },
    });
    if (!group) throw new NotFoundException('المجموعة غير موجودة');
    if (group.archivedAt) throw new ConflictException('المجموعة مؤرشفة');

    const sessionDate = dto.date ? parseIsoDate(dto.date) : toCivil(new Date());
    const weekday = localWeekdayName(sessionDate);
    const scheduled = group.sessionDays.some((day) => day.dayOfWeek === weekday);
    if (!scheduled && !dto.confirmOffSchedule) {
      throw new ConflictException({
        message: 'اليوم ده مش من أيام حصص المجموعة. أكّد التسجيل خارج الجدول للمتابعة',
        code: 'OFF_SCHEDULE',
        weekday,
      });
    }

    const existing = await this.prisma.attendanceSession.findUnique({
      where: { classGroupId_sessionDate: { classGroupId: group.id, sessionDate } },
    });
    if (existing) return this.getSession(tenantId, existing.id);

    const session = await this.prisma.attendanceSession.create({
      data: { tenantId, classGroupId: group.id, sessionDate, status: 'DRAFT' },
    });
    await this.audit.log({
      tenantId,
      userId,
      entityType: 'ATTENDANCE_SESSION',
      entityId: session.id,
      action: AUDIT_ACTIONS.CREATED,
      newValue: { classGroupId: group.id, sessionDate: toIsoDate(sessionDate), offSchedule: !scheduled },
    });
    return this.getSession(tenantId, session.id);
  }

  async getSession(tenantId: string, id: string) {
    const session = await this.prisma.attendanceSession.findFirst({
      where: { id, tenantId },
      include: {
        classGroup: { include: { sessionDays: true } },
        records: { include: { student: { select: { id: true, fullName: true, archivedAt: true } } } },
      },
    });
    if (!session) throw new NotFoundException('جلسة الحضور غير موجودة');

    const settings = await this.tenants.getSettings(tenantId);
    const roster = await this.prisma.student.findMany({
      where: { tenantId, classGroupId: session.classGroupId, archivedAt: null },
      include: {
        guardian: { select: { id: true, fullName: true, phones: { where: { archivedAt: null } } } },
      },
      orderBy: { fullName: 'asc' },
    });

    const recordByStudent = new Map(session.records.map((record) => [record.studentId, record]));
    const students: Array<{
      id: string;
      fullName: string;
      guardian: unknown;
      paid: boolean;
      status: AttendanceStatus | null;
      recordId: string | null;
      blockedToPresent: boolean;
    }> = [];
    for (const student of roster) {
      const paid = await this.payments.isStudentPaidInCycle(tenantId, student.id, session.sessionDate);
      const record = recordByStudent.get(student.id);
      students.push({
        id: student.id,
        fullName: student.fullName,
        guardian: student.guardian,
        paid,
        status: record?.status ?? null,
        recordId: record?.id ?? null,
        blockedToPresent: settings.blockAttendanceForUnpaidStudents && !paid,
      });
    }

    const editWindowEndsAt =
      settings.attendanceEditWindowDays > 0 && session.finalizedAt
        ? addDays(session.finalizedAt, settings.attendanceEditWindowDays)
        : null;

    return {
      id: session.id,
      sessionDate: toIsoDate(session.sessionDate),
      status: session.status,
      classGroup: {
        id: session.classGroup.id,
        name: session.classGroup.name,
        defaultMonthlyPrice: session.classGroup.defaultMonthlyPrice,
        sessionDays: session.classGroup.sessionDays.map((day) => day.dayOfWeek),
      },
      finalizedAt: session.finalizedAt,
      reopenedAt: session.reopenedAt,
      editWindowEndsAt,
      canReopen:
        session.status === 'FINALIZED' &&
        editWindowEndsAt !== null &&
        editWindowEndsAt.getTime() > Date.now(),
      students,
      summary: this.buildSummary(students),
    };
  }

  async mark(tenantId: string, userId: string, sessionId: string, dto: MarkAttendanceDto) {
    await this.tenants.assertWritable(tenantId);
    const session = await this.prisma.attendanceSession.findFirst({ where: { id: sessionId, tenantId } });
    if (!session) throw new NotFoundException('جلسة الحضور غير موجودة');
    if (session.status === 'FINALIZED') {
      throw new ConflictException('الجلسة معتمدة. لازم Reopen قبل التعديل');
    }

    const student = await this.prisma.student.findFirst({
      where: { id: dto.studentId, tenantId },
    });
    if (!student) throw new NotFoundException('الطالب غير موجود');
    if (student.archivedAt) throw new ConflictException('الطالب مؤرشف');
    if (student.classGroupId !== session.classGroupId) {
      throw new BadRequestException('الطالب مش في المجموعة بتاعة الجلسة');
    }

    const settings = await this.tenants.getSettings(tenantId);
    if (settings.blockAttendanceForUnpaidStudents && dto.status === AttendanceStatus.PRESENT) {
      const paid = await this.payments.isStudentPaidInCycle(tenantId, student.id, session.sessionDate);
      if (!paid) {
        throw new ConflictException({
          message: 'الطالب غير مسدد، وممنوع تسجيله حاضر حسب إعدادات السنتر',
          code: 'UNPAID_CANNOT_BE_PRESENT',
        });
      }
    }

    const previous = await this.prisma.attendanceRecord.findUnique({
      where: { attendanceSessionId_studentId: { attendanceSessionId: session.id, studentId: student.id } },
    });

    const record = await this.prisma.attendanceRecord.upsert({
      where: { attendanceSessionId_studentId: { attendanceSessionId: session.id, studentId: student.id } },
      create: {
        tenantId,
        attendanceSessionId: session.id,
        studentId: student.id,
        status: dto.status,
        markedByUserId: userId,
      },
      update: { status: dto.status, markedByUserId: userId },
    });

    if (previous?.status !== dto.status) {
      await this.audit.log({
        tenantId,
        userId,
        entityType: 'ATTENDANCE_RECORD',
        entityId: record.id,
        action: AUDIT_ACTIONS.STATUS_CHANGED,
        oldValue: previous ? { status: previous.status } : null,
        newValue: { status: record.status, studentId: student.id, sessionId: session.id },
      });
    }

    return record;
  }

  async finalize(tenantId: string, userId: string, sessionId: string, dto: FinalizeSessionDto) {
    await this.tenants.assertWritable(tenantId);
    const session = await this.prisma.attendanceSession.findFirst({ where: { id: sessionId, tenantId } });
    if (!session) throw new NotFoundException('جلسة الحضور غير موجودة');
    if (session.status === 'FINALIZED') throw new ConflictException('الجلسة معتمدة بالفعل');

    const roster = await this.prisma.student.findMany({
      where: { tenantId, classGroupId: session.classGroupId, archivedAt: null },
      select: { id: true, fullName: true },
    });
    const records = await this.prisma.attendanceRecord.findMany({ where: { attendanceSessionId: session.id } });
    const marked = new Set(records.map((record) => record.studentId));
    const missing = roster.filter((student) => !marked.has(student.id));

    if (missing.length > 0 && !dto.markMissingAsAbsent) {
      throw new ConflictException({
        message: `فيه ${missing.length} طالب لم يُسجَّل حضورهم. سجّلهم أو أكّد اعتبارهم غائبين`,
        code: 'UNMARKED_STUDENTS',
        students: missing,
      });
    }

    if (missing.length > 0) {
      await this.prisma.attendanceRecord.createMany({
        data: missing.map((student) => ({
          tenantId,
          attendanceSessionId: session.id,
          studentId: student.id,
          status: AttendanceStatus.ABSENT,
          markedByUserId: userId,
        })),
      });
    }

    const finalized = await this.prisma.attendanceSession.update({
      where: { id: session.id },
      data: { status: 'FINALIZED', finalizedAt: new Date(), finalizedByUserId: userId },
    });

    const allRecords = await this.prisma.attendanceRecord.findMany({ where: { attendanceSessionId: session.id } });
    const smsResult = await this.sms.enqueueForAttendanceSession(tenantId, session.id, allRecords);

    await this.audit.log({
      tenantId,
      userId,
      entityType: 'ATTENDANCE_SESSION',
      entityId: session.id,
      action: AUDIT_ACTIONS.FINALIZED,
      oldValue: { status: 'DRAFT' },
      newValue: {
        status: 'FINALIZED',
        summary: this.buildSummary(allRecords),
        autoMarkedAbsent: missing.length,
        smsQueued: smsResult.queued,
      },
    });

    return { ...finalized, summary: this.buildSummary(allRecords), sms: smsResult };
  }

  async reopen(tenantId: string, userId: string, sessionId: string, dto: ReopenSessionDto) {
    const session = await this.prisma.attendanceSession.findFirst({ where: { id: sessionId, tenantId } });
    if (!session) throw new NotFoundException('جلسة الحضور غير موجودة');
    if (session.status !== 'FINALIZED') throw new ConflictException('الجلسة مش معتمدة أصلًا');

    const settings = await this.tenants.getSettings(tenantId);
    if (settings.attendanceEditWindowDays <= 0) {
      throw new ConflictException('نافذة تعديل الحضور مغلقة حسب إعدادات السنتر');
    }
    const windowEnds = addDays(session.finalizedAt as Date, settings.attendanceEditWindowDays);
    if (Date.now() > windowEnds.getTime()) {
      throw new ConflictException({
        message: `انتهت نافذة التعديل (${settings.attendanceEditWindowDays} يوم من الاعتماد)`,
        code: 'EDIT_WINDOW_CLOSED',
        windowEndsAt: windowEnds,
      });
    }

    const reopened = await this.prisma.attendanceSession.update({
      where: { id: session.id },
      data: { status: 'DRAFT', reopenedAt: new Date(), reopenedByUserId: userId },
    });

    const cancelled = await this.sms.cancelPendingForSource(tenantId, 'ATTENDANCE_SESSION', session.id);

    await this.audit.log({
      tenantId,
      userId,
      entityType: 'ATTENDANCE_SESSION',
      entityId: session.id,
      action: AUDIT_ACTIONS.REOPENED,
      oldValue: { status: 'FINALIZED' },
      newValue: { status: 'DRAFT', cancelledSms: cancelled },
      reason: dto.reason ?? null,
    });

    return reopened;
  }

  async listSessions(
    tenantId: string,
    query: { date?: string; from?: string; to?: string; classGroupId?: string; page?: string; limit?: string },
  ) {
    const { page, limit, skip, take } = resolvePagination(query, 50);
    const where: Prisma.AttendanceSessionWhereInput = {
      tenantId,
      ...(query.classGroupId ? { classGroupId: query.classGroupId } : {}),
      ...(query.date ? { sessionDate: parseIsoDate(query.date) } : {}),
      ...(query.from || query.to
        ? {
            sessionDate: {
              ...(query.from ? { gte: parseIsoDate(query.from) } : {}),
              ...(query.to ? { lte: parseIsoDate(query.to) } : {}),
            },
          }
        : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.attendanceSession.findMany({
        where,
        include: {
          classGroup: { select: { id: true, name: true } },
          records: { select: { status: true } },
        },
        orderBy: [{ sessionDate: 'desc' }, { createdAt: 'desc' }],
        skip,
        take,
      }),
      this.prisma.attendanceSession.count({ where }),
    ]);

    const enriched = items.map((session) => ({
      id: session.id,
      sessionDate: toIsoDate(session.sessionDate),
      status: session.status,
      classGroup: session.classGroup,
      summary: this.buildSummary(session.records),
      finalizedAt: session.finalizedAt,
    }));
    return paginated(enriched, total, page, limit);
  }

  /** Groups that have a session today, plus whether attendance was opened yet. */
  async todayBoard(tenantId: string, date?: string) {
    const target = date ? parseIsoDate(date) : toCivil(new Date());
    const weekday = localWeekdayName(target);
    const groups = await this.prisma.classGroup.findMany({
      where: { tenantId, archivedAt: null, sessionDays: { some: { dayOfWeek: weekday as never } } },
      include: {
        _count: { select: { students: true } },
        attendanceSessions: { where: { sessionDate: target } },
      },
      orderBy: { name: 'asc' },
    });
    return {
      date: toIsoDate(target),
      weekday,
      groups: groups.map((group) => ({
        id: group.id,
        name: group.name,
        students: group._count.students,
        session: group.attendanceSessions[0]
          ? { id: group.attendanceSessions[0].id, status: group.attendanceSessions[0].status }
          : null,
      })),
    };
  }

  async studentStats(tenantId: string, studentId: string) {
    const student = await this.prisma.student.findFirst({ where: { id: studentId, tenantId } });
    if (!student) throw new NotFoundException('الطالب غير موجود');
    const grouped = await this.prisma.attendanceRecord.groupBy({
      by: ['status'],
      where: { tenantId, studentId },
      _count: { _all: true },
    });
    const counts = { PRESENT: 0, ABSENT: 0, LATE: 0 };
    grouped.forEach((row) => {
      counts[row.status] = row._count._all;
    });
    return { ...counts, total: counts.PRESENT + counts.ABSENT + counts.LATE };
  }

  buildSummary(records: Array<{ status: AttendanceStatus | null }>) {
    const summary = { present: 0, absent: 0, late: 0, total: records.length };
    records.forEach((record) => {
      if (record.status === 'PRESENT') summary.present += 1;
      if (record.status === 'ABSENT') summary.absent += 1;
      if (record.status === 'LATE') summary.late += 1;
    });
    return summary;
  }
}
