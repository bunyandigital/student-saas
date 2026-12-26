import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AttendanceRecord,
  Prisma,
  SmsMessageType,
  SmsRequest,
  SmsRequestSource,
  SmsRequestStatus,
  SmsSendMode,
} from '@prisma/client';
import { AUDIT_ACTIONS, AuditService } from '../audit/audit.service';
import { localParts, toIsoDate } from '../../common/utils/dates';
import { deterministicUuid, newUuid } from '../../common/utils/ids';
import { paginated, resolvePagination } from '../../common/utils/pagination';
import { PrismaService } from '../../prisma/prisma.service';
import { TenantsService } from '../tenants/tenants.service';
import { CreateManualSmsDto } from './dto/sms.dto';
import { ConsoleSmsProvider } from './providers/console.provider';
import { HttpSmsProvider } from './providers/http.provider';
import { SmsProvider } from './providers/sms-provider.interface';
import { TestSmsProvider } from './providers/test.provider';
import { absenceMessage, announcementMessage, lateMessage, paymentReminderMessage } from './templates';

export interface EnqueueResult {
  queued: number;
  skipped: number;
  noRecipient: number;
}

@Injectable()
export class SmsService {
  private readonly logger = new Logger(SmsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly tenants: TenantsService,
    private readonly audit: AuditService,
  ) {}

  async getTypeSettings(tenantId: string) {
    const rows = await this.prisma.smsTypeSetting.findMany({
      where: { tenantId },
      orderBy: { messageType: 'asc' },
    });
    if (rows.length === 0) {
      await this.prisma.smsTypeSetting.createMany({
        data: [
          { tenantId, messageType: SmsMessageType.ABSENCE, mode: SmsSendMode.AUTOMATIC },
          { tenantId, messageType: SmsMessageType.LATE, mode: SmsSendMode.MANUAL },
          { tenantId, messageType: SmsMessageType.PAYMENT_REMINDER, mode: SmsSendMode.MANUAL },
          { tenantId, messageType: SmsMessageType.GENERAL_ANNOUNCEMENT, mode: SmsSendMode.MANUAL },
        ],
      });
      return this.prisma.smsTypeSetting.findMany({ where: { tenantId }, orderBy: { messageType: 'asc' } });
    }
    return rows;
  }

  async updateTypeSetting(tenantId: string, userId: string, messageType: SmsMessageType, mode: SmsSendMode) {
    const current = await this.prisma.smsTypeSetting.findUnique({
      where: { tenantId_messageType: { tenantId, messageType } },
    });
    const updated = await this.prisma.smsTypeSetting.upsert({
      where: { tenantId_messageType: { tenantId, messageType } },
      create: { tenantId, messageType, mode },
      update: { mode },
    });
    await this.audit.log({
      tenantId,
      userId,
      entityType: 'SMS_REQUEST',
      entityId: updated.id,
      action: AUDIT_ACTIONS.UPDATED,
      oldValue: { messageType, mode: current?.mode ?? null },
      newValue: { messageType, mode: updated.mode },
    });
    return updated;
  }

  private async modeFor(tenantId: string, messageType: SmsMessageType): Promise<SmsSendMode> {
    const rows = await this.getTypeSettings(tenantId);
    return rows.find((row) => row.messageType === messageType)?.mode ?? SmsSendMode.MANUAL;
  }

  private async targetPhoneFor(studentId: string): Promise<string | null> {
    const student = await this.prisma.student.findUnique({
      where: { id: studentId },
      include: {
        guardian: {
          include: { phones: { where: { archivedAt: null }, orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }] } },
        },
      },
    });
    const phone = student?.guardian?.phones[0];
    return phone?.phoneNumber ?? null;
  }

  private async tenantSmsMode(tenantId: string): Promise<'TEST' | 'REAL'> {
    const settings = await this.tenants.getSettings(tenantId);
    return settings.smsMode;
  }

  /** Called by AttendanceModule on finalize — only AUTOMATIC types are queued. */
  async enqueueForAttendanceSession(
    tenantId: string,
    sessionId: string,
    records: AttendanceRecord[],
  ): Promise<EnqueueResult> {
    await this.tenants.assertSmsAllowed(tenantId);
    const session = await this.prisma.attendanceSession.findUnique({
      where: { id: sessionId },
      include: { classGroup: true },
    });
    if (!session) throw new NotFoundException('جلسة الحضور غير موجودة');

    const tenant = await this.tenants.findByIdOrFail(tenantId);
    const isTestMode = (await this.tenantSmsMode(tenantId)) === 'TEST';
    const result: EnqueueResult = { queued: 0, skipped: 0, noRecipient: 0 };

    const modeRows = await this.getTypeSettings(tenantId);
    const modeByType = new Map(modeRows.map((row) => [row.messageType, row.mode]));
    const studentIds = Array.from(new Set(records.map((record) => record.studentId)));
    const studentRows = studentIds.length
      ? await this.prisma.student.findMany({
          where: { id: { in: studentIds } },
          include: {
            guardian: {
              include: {
                phones: {
                  where: { archivedAt: null },
                  orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
                },
              },
            },
          },
        })
      : [];
    const studentById = new Map(studentRows.map((student) => [student.id, student]));

    for (const record of records) {
      const messageType =
        record.status === 'ABSENT' ? SmsMessageType.ABSENCE : record.status === 'LATE' ? SmsMessageType.LATE : null;
      if (!messageType) continue;

      const mode = modeByType.get(messageType) ?? SmsSendMode.MANUAL;
      if (mode !== SmsSendMode.AUTOMATIC) {
        result.skipped += 1;
        continue;
      }

      const student = studentById.get(record.studentId);
      if (!student) continue;
      const phone = student.guardian?.phones[0]?.phoneNumber ?? null;
      const body =
        messageType === SmsMessageType.ABSENCE
          ? absenceMessage({
              tenantName: tenant.name,
              studentName: student.fullName,
              groupName: session.classGroup.name,
              date: toIsoDate(session.sessionDate),
            })
          : lateMessage({
              tenantName: tenant.name,
              studentName: student.fullName,
              groupName: session.classGroup.name,
              date: toIsoDate(session.sessionDate),
            });

      const created = await this.upsertRequest({
        tenantId,
        studentId: student.id,
        messageType,
        messageBody: body,
        sourceType: SmsRequestSource.ATTENDANCE_SESSION,
        sourceId: session.id,
        targetPhone: phone,
        isTestMode,
      });
      if (created === 'NO_RECIPIENT') result.noRecipient += 1;
      else result.queued += 1;
    }

    return result;
  }

  private async upsertRequest(input: {
    tenantId: string;
    studentId: string;
    messageType: SmsMessageType;
    messageBody: string;
    sourceType: SmsRequestSource;
    sourceId: string;
    targetPhone: string | null;
    isTestMode: boolean;
  }): Promise<'QUEUED' | 'NO_RECIPIENT' | 'EXISTS'> {
    const key = {
      sourceType_sourceId_studentId_messageType: {
        sourceType: input.sourceType,
        sourceId: input.sourceId,
        studentId: input.studentId,
        messageType: input.messageType,
      },
    };
    const existing = await this.prisma.smsRequest.findUnique({ where: key });
    const status = input.targetPhone ? SmsRequestStatus.PENDING : SmsRequestStatus.NO_RECIPIENT;

    if (!existing) {
      await this.prisma.smsRequest.create({
        data: {
          tenantId: input.tenantId,
          studentId: input.studentId,
          targetPhone: input.targetPhone,
          messageType: input.messageType,
          messageBody: input.messageBody,
          sourceType: input.sourceType,
          sourceId: input.sourceId,
          status,
          isTestMode: input.isTestMode,
        },
      });
      return input.targetPhone ? 'QUEUED' : 'NO_RECIPIENT';
    }

    if (existing.status === SmsRequestStatus.SENT) return 'EXISTS';
    await this.prisma.smsRequest.update({
      where: { id: existing.id },
      data: { status, messageBody: input.messageBody, targetPhone: input.targetPhone, isTestMode: input.isTestMode },
    });
    return input.targetPhone ? 'QUEUED' : 'NO_RECIPIENT';
  }

  /** Teacher-triggered send from a finalized session (manual mode). */
  async sendFromSession(
    tenantId: string,
    userId: string,
    sessionId: string,
    messageTypes: SmsMessageType[],
  ): Promise<EnqueueResult> {
    await this.tenants.assertSmsAllowed(tenantId);
    const session = await this.prisma.attendanceSession.findUnique({
      where: { id: sessionId },
      include: { classGroup: true, records: true },
    });
    if (!session) throw new NotFoundException('جلسة الحضور غير موجودة');
    if (session.status !== 'FINALIZED') {
      throw new BadRequestException('اعتمد الحضور الأول قبل إرسال رسائل الغياب');
    }

    const tenant = await this.tenants.findByIdOrFail(tenantId);
    const isTestMode = (await this.tenantSmsMode(tenantId)) === 'TEST';
    const result: EnqueueResult = { queued: 0, skipped: 0, noRecipient: 0 };

    for (const record of session.records) {
      const messageType =
        record.status === 'ABSENT' ? SmsMessageType.ABSENCE : record.status === 'LATE' ? SmsMessageType.LATE : null;
      if (!messageType || !messageTypes.includes(messageType)) continue;

      const student = await this.prisma.student.findUnique({ where: { id: record.studentId } });
      if (!student) continue;
      const phone = await this.targetPhoneFor(student.id);
      const body =
        messageType === SmsMessageType.ABSENCE
          ? absenceMessage({
              tenantName: tenant.name,
              studentName: student.fullName,
              groupName: session.classGroup.name,
              date: toIsoDate(session.sessionDate),
            })
          : lateMessage({
              tenantName: tenant.name,
              studentName: student.fullName,
              groupName: session.classGroup.name,
              date: toIsoDate(session.sessionDate),
            });

      const outcome = await this.upsertRequest({
        tenantId,
        studentId: student.id,
        messageType,
        messageBody: body,
        sourceType: SmsRequestSource.ATTENDANCE_SESSION,
        sourceId: session.id,
        targetPhone: phone,
        isTestMode,
      });
      if (outcome === 'NO_RECIPIENT') result.noRecipient += 1;
      else if (outcome === 'QUEUED') result.queued += 1;
      else result.skipped += 1;
    }

    await this.audit.log({
      tenantId,
      userId,
      entityType: 'SMS_REQUEST',
      entityId: session.id,
      action: AUDIT_ACTIONS.CREATED,
      newValue: { manualSend: true, messageTypes, ...result },
    });
    return result;
  }

  async createManual(tenantId: string, userId: string, dto: CreateManualSmsDto): Promise<EnqueueResult> {
    await this.tenants.assertSmsAllowed(tenantId);
    const tenant = await this.tenants.findByIdOrFail(tenantId);
    const isTestMode = (await this.tenantSmsMode(tenantId)) === 'TEST';
    const result: EnqueueResult = { queued: 0, skipped: 0, noRecipient: 0 };

    if (dto.messageType === SmsMessageType.GENERAL_ANNOUNCEMENT) {
      if (!dto.body) throw new BadRequestException('اكتب نص الإعلان');
      const students = await this.prisma.student.findMany({
        where: { tenantId, archivedAt: null, ...(dto.classGroupId ? { classGroupId: dto.classGroupId } : {}) },
      });
      const batchId = newUuid();
      for (const student of students) {
        const phone = await this.targetPhoneFor(student.id);
        const outcome = await this.upsertRequest({
          tenantId,
          studentId: student.id,
          messageType: SmsMessageType.GENERAL_ANNOUNCEMENT,
          messageBody: announcementMessage({ tenantName: tenant.name, studentName: student.fullName, customBody: dto.body }),
          sourceType: SmsRequestSource.GENERAL_ANNOUNCEMENT_MANUAL,
          sourceId: batchId,
          targetPhone: phone,
          isTestMode,
        });
        if (outcome === 'NO_RECIPIENT') result.noRecipient += 1;
        else result.queued += 1;
      }
      return result;
    }

    if (!dto.studentId) throw new BadRequestException('حدد الطالب');
    const student = await this.prisma.student.findFirst({ where: { id: dto.studentId, tenantId } });
    if (!student) throw new NotFoundException('الطالب غير موجود');
    const phone = await this.targetPhoneFor(student.id);
    const parts = localParts(new Date());
    const cycleSeed = parts.year + '-' + String(parts.month).padStart(2, '0');
    const body =
      dto.messageType === SmsMessageType.PAYMENT_REMINDER
        ? paymentReminderMessage({
            tenantName: tenant.name,
            studentName: student.fullName,
            monthLabel: cycleSeed,
          })
        : dto.body ?? '';

    if (!body) throw new BadRequestException('اكتب نص الرسالة');

    const outcome = await this.upsertRequest({
      tenantId,
      studentId: student.id,
      messageType: dto.messageType,
      messageBody: body,
      sourceType:
        dto.messageType === SmsMessageType.PAYMENT_REMINDER
          ? SmsRequestSource.PAYMENT_REMINDER_MANUAL
          : SmsRequestSource.GENERAL_ANNOUNCEMENT_MANUAL,
      sourceId: deterministicUuid(tenantId + ':' + student.id + ':' + dto.messageType + ':' + cycleSeed),
      targetPhone: phone,
      isTestMode,
    });
    if (outcome === 'NO_RECIPIENT') result.noRecipient += 1;
    else if (outcome === 'QUEUED') result.queued += 1;
    else result.skipped += 1;
    return result;
  }

  async list(
    tenantId: string,
    query: { status?: SmsRequestStatus; messageType?: SmsMessageType; page?: string; limit?: string },
  ) {
    const { page, limit, skip, take } = resolvePagination(query, 50);
    const where: Prisma.SmsRequestWhereInput = {
      tenantId,
      ...(query.status ? { status: query.status } : {}),
      ...(query.messageType ? { messageType: query.messageType } : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.smsRequest.findMany({
        where,
        include: {
          student: { select: { id: true, fullName: true } },
          attempts: { orderBy: { attemptNumber: 'asc' } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      this.prisma.smsRequest.count({ where }),
    ]);
    return paginated(items, total, page, limit);
  }

  async stats(tenantId: string) {
    const grouped = await this.prisma.smsRequest.groupBy({
      by: ['status'],
      where: { tenantId },
      _count: { _all: true },
    });
    const counts: Record<string, number> = { PENDING: 0, SENT: 0, FAILED: 0, NO_RECIPIENT: 0, CANCELLED: 0 };
    grouped.forEach((row) => {
      counts[row.status] = row._count._all;
    });
    return counts;
  }

  async retry(tenantId: string, userId: string, id: string) {
    const request = await this.prisma.smsRequest.findFirst({ where: { id, tenantId } });
    if (!request) throw new NotFoundException('الرسالة غير موجودة');
    if (!request.targetPhone) throw new BadRequestException('مفيش رقم لولي الأمر لهذا الطالب');
    await this.prisma.smsRequest.update({
      where: { id },
      data: { status: SmsRequestStatus.PENDING },
    });
    await this.audit.log({
      tenantId,
      userId,
      entityType: 'SMS_REQUEST',
      entityId: id,
      action: AUDIT_ACTIONS.STATUS_CHANGED,
      oldValue: { status: request.status },
      newValue: { status: 'PENDING', reason: 'manual retry' },
    });
    return this.sendRequest(id);
  }

  async cancel(tenantId: string, userId: string, id: string) {
    const request = await this.prisma.smsRequest.findFirst({ where: { id, tenantId } });
    if (!request) throw new NotFoundException('الرسالة غير موجودة');
    if (request.status === SmsRequestStatus.SENT) throw new BadRequestException('الرسالة اتبعتت بالفعل');
    const updated = await this.prisma.smsRequest.update({
      where: { id },
      data: { status: SmsRequestStatus.CANCELLED },
    });
    await this.audit.log({
      tenantId,
      userId,
      entityType: 'SMS_REQUEST',
      entityId: id,
      action: AUDIT_ACTIONS.STATUS_CHANGED,
      oldValue: { status: request.status },
      newValue: { status: 'CANCELLED' },
    });
    return updated;
  }

  async cancelPendingForSource(tenantId: string, sourceType: SmsRequestSource, sourceId: string): Promise<number> {
    const result = await this.prisma.smsRequest.updateMany({
      where: { tenantId, sourceType, sourceId, status: SmsRequestStatus.PENDING },
      data: { status: SmsRequestStatus.CANCELLED },
    });
    return result.count;
  }

  private resolveProvider(isTestMode: boolean): SmsProvider {
    if (isTestMode) return new TestSmsProvider();
    const provider = this.config.get<string>('sms.provider') ?? 'console';
    if (provider === 'http') {
      return new HttpSmsProvider({
        url: this.config.get<string>('sms.httpUrl') ?? '',
        token: this.config.get<string>('sms.httpToken'),
        sender: this.config.get<string>('sms.httpSender'),
      });
    }
    return new ConsoleSmsProvider();
  }

  async sendRequest(id: string): Promise<SmsRequest> {
    const request = await this.prisma.smsRequest.findUnique({ where: { id }, include: { attempts: true } });
    if (!request) throw new NotFoundException('الرسالة غير موجودة');
    if (request.status !== SmsRequestStatus.PENDING) return request;

    if (!request.targetPhone) {
      return this.prisma.smsRequest.update({ where: { id }, data: { status: SmsRequestStatus.NO_RECIPIENT } });
    }

    const maxAttempts = this.config.get<number>('sms.maxAttempts') ?? 3;
    const attemptNumber = request.attempts.length + 1;
    if (attemptNumber > maxAttempts) {
      return this.prisma.smsRequest.update({ where: { id }, data: { status: SmsRequestStatus.FAILED } });
    }

    const provider = this.resolveProvider(request.isTestMode);
    const result = await provider.send(request.targetPhone, request.messageBody);

    await this.prisma.smsAttempt.create({
      data: {
        tenantId: request.tenantId,
        smsRequestId: request.id,
        attemptNumber,
        succeeded: result.succeeded,
        providerName: result.providerName,
        providerRef: result.providerRef ?? null,
        errorMessage: result.errorMessage ?? null,
      },
    });

    const status = result.succeeded
      ? SmsRequestStatus.SENT
      : attemptNumber >= maxAttempts
        ? SmsRequestStatus.FAILED
        : SmsRequestStatus.PENDING;

    return this.prisma.smsRequest.update({ where: { id }, data: { status } });
  }

  async processPending(limit = 20) {
    const pending = await this.prisma.smsRequest.findMany({
      where: { status: SmsRequestStatus.PENDING },
      orderBy: { createdAt: 'asc' },
      take: limit,
    });
    let sent = 0;
    let failed = 0;
    let stillPending = 0;
    for (const request of pending) {
      try {
        const updated = await this.sendRequest(request.id);
        if (updated.status === SmsRequestStatus.SENT) sent += 1;
        else if (updated.status === SmsRequestStatus.FAILED) failed += 1;
        else stillPending += 1;
      } catch (error) {
        this.logger.error('SMS send failed for ' + request.id + ': ' + (error as Error).message);
        failed += 1;
      }
    }
    return { processed: pending.length, sent, failed, stillPending };
  }
}
