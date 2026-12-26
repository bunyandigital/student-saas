import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma, SmsSendMode, SmsMessageType, Tenant, TenantSettings, TenantStatus } from '@prisma/client';
import { AUDIT_ACTIONS, AuditService } from '../audit/audit.service';
import { computeBillingPeriod, computeTrialEnd } from '../../common/utils/billing-period';
import { addDays } from '../../common/utils/dates';
import { PrismaService } from '../../prisma/prisma.service';
import { UpdateTenantSettingsDto } from './dto/update-tenant-settings.dto';

export const DEFAULT_SMS_MODES: Record<SmsMessageType, SmsSendMode> = {
  ABSENCE: SmsSendMode.AUTOMATIC,
  LATE: SmsSendMode.MANUAL,
  PAYMENT_REMINDER: SmsSendMode.MANUAL,
  GENERAL_ANNOUNCEMENT: SmsSendMode.MANUAL,
};

export interface SubscriptionState {
  status: TenantStatus;
  periodStart: Date;
  periodEnd: Date;
  dueDate: Date;
  trialEndsAt: Date;
  graceEndsAt: Date;
  archiveAt: Date;
  daysUntilDue: number;
  billingRecord: {
    id: string;
    status: string;
    amountDue: string;
    activeStudentCount: number;
    pricePerStudent: string;
    confirmedAt: Date | null;
  } | null;
  canWrite: boolean;
  canSendSms: boolean;
}

export class ForbiddenSubscriptionError extends ForbiddenException {
  constructor(status: TenantStatus) {
    super({
      message:
        status === TenantStatus.RESTRICTED
          ? 'الاشتراك موقوف مؤقتًا: يمكنك عرض البيانات لكن لا يمكن الإضافة أو إرسال الرسائل'
          : 'الحساب مؤرشف: جدّد الاشتراك لإعادة التفعيل',
      code: 'SUBSCRIPTION_RESTRICTED',
      status,
    });
  }
}

@Injectable()
export class TenantsService {
  private static readonly STATE_TTL_MS = 15_000;
  private readonly stateCache = new Map<string, { at: number; state: SubscriptionState }>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly audit: AuditService,
  ) {}

  private get timezone(): string {
    return this.config.get<string>('business.timezone') ?? 'Africa/Cairo';
  }

  get trialDays(): number {
    return this.config.get<number>('business.trialDays') ?? 7;
  }

  async createWithOwner(input: {
    tenantName: string;
    email: string;
    passwordHash: string;
    fullName?: string | null;
  }): Promise<{ tenant: Tenant; settings: TenantSettings; userId: string }> {
    return this.prisma.$transaction(async (tx) => {
      const tenant = await tx.tenant.create({ data: { name: input.tenantName, status: TenantStatus.TRIAL } });
      const settings = await tx.tenantSettings.create({ data: { tenantId: tenant.id } });
      const user = await tx.user.create({
        data: {
          tenantId: tenant.id,
          email: input.email,
          passwordHash: input.passwordHash,
          fullName: input.fullName ?? null,
        },
      });
      await tx.smsTypeSetting.createMany({
        data: Object.entries(DEFAULT_SMS_MODES).map(([messageType, mode]) => ({
          tenantId: tenant.id,
          messageType: messageType as SmsMessageType,
          mode,
        })),
      });
      return { tenant, settings, userId: user.id };
    });
  }

  async findByIdOrFail(tenantId: string): Promise<Tenant & { settings: TenantSettings | null }> {
    const tenant = await this.prisma.tenant.findUnique({ where: { id: tenantId }, include: { settings: true } });
    if (!tenant) throw new NotFoundException('الحساب غير موجود');
    return tenant;
  }

  async getSettings(tenantId: string): Promise<TenantSettings> {
    const existing = await this.prisma.tenantSettings.findUnique({ where: { tenantId } });
    if (existing) return existing;
    await this.findByIdOrFail(tenantId);
    return this.prisma.tenantSettings.create({ data: { tenantId } });
  }

  async updateSettings(tenantId: string, userId: string, dto: UpdateTenantSettingsDto): Promise<TenantSettings> {
    const current = await this.getSettings(tenantId);
    const updated = await this.prisma.tenantSettings.update({
      where: { tenantId },
      data: {
        gracePeriodDays: dto.gracePeriodDays ?? current.gracePeriodDays,
        archiveAfterRestrictedDays: dto.archiveAfterRestrictedDays ?? current.archiveAfterRestrictedDays,
        studentBillingCycleType: dto.studentBillingCycleType ?? current.studentBillingCycleType,
        blockAttendanceForUnpaidStudents:
          dto.blockAttendanceForUnpaidStudents ?? current.blockAttendanceForUnpaidStudents,
        attendanceEditWindowDays: dto.attendanceEditWindowDays ?? current.attendanceEditWindowDays,
        smsMode: dto.smsMode ?? current.smsMode,
      },
    });
    this.stateCache.delete(tenantId);
    await this.audit.log({
      tenantId,
      userId,
      entityType: 'TENANT_SETTINGS',
      entityId: current.id,
      action: AUDIT_ACTIONS.UPDATED,
      oldValue: {
        gracePeriodDays: current.gracePeriodDays,
        archiveAfterRestrictedDays: current.archiveAfterRestrictedDays,
        studentBillingCycleType: current.studentBillingCycleType,
        blockAttendanceForUnpaidStudents: current.blockAttendanceForUnpaidStudents,
        attendanceEditWindowDays: current.attendanceEditWindowDays,
        smsMode: current.smsMode,
      },
      newValue: {
        gracePeriodDays: updated.gracePeriodDays,
        archiveAfterRestrictedDays: updated.archiveAfterRestrictedDays,
        studentBillingCycleType: updated.studentBillingCycleType,
        blockAttendanceForUnpaidStudents: updated.blockAttendanceForUnpaidStudents,
        attendanceEditWindowDays: updated.attendanceEditWindowDays,
        smsMode: updated.smsMode,
      },
    });
    return updated;
  }

  /**
   * Single source of truth for the tenant lifecycle (PRD 5.3.c).
   * Computed on read and persisted whenever the effective status changes,
   * so a missed scheduler run can never leave the data wrong.
   */
  async getSubscriptionState(tenantId: string, now?: Date): Promise<SubscriptionState> {
    if (now) return this.computeSubscriptionState(tenantId, now);
    const clock = Date.now();
    const cached = this.stateCache.get(tenantId);
    if (cached && clock - cached.at < TenantsService.STATE_TTL_MS) return cached.state;
    const state = await this.computeSubscriptionState(tenantId, new Date(clock));
    this.stateCache.set(tenantId, { at: clock, state });
    return state;
  }

  invalidateSubscriptionCache(tenantId: string): void {
    this.stateCache.delete(tenantId);
  }

  private async computeSubscriptionState(tenantId: string, now: Date): Promise<SubscriptionState> {
    const tenant = await this.findByIdOrFail(tenantId);
    const settings = tenant.settings ?? (await this.getSettings(tenantId));

    const { periodStart, periodEnd, isFirstPeriod } = computeBillingPeriod(tenant.createdAt, now, this.timezone);
    const trialEndsAt = computeTrialEnd(tenant.createdAt, this.trialDays);
    const dueDate = isFirstPeriod ? trialEndsAt : periodStart;

    const record = await this.prisma.billingRecord.findUnique({
      where: { tenantId_periodStart: { tenantId, periodStart } },
    });

    const graceEndsAt = addDays(dueDate, settings.gracePeriodDays);
    const archiveAt = addDays(graceEndsAt, settings.archiveAfterRestrictedDays);

    let status: TenantStatus;
    if (tenant.status === TenantStatus.ARCHIVED) {
      status = TenantStatus.ARCHIVED;
    } else if (record?.status === 'CONFIRMED') {
      status = TenantStatus.ACTIVE;
    } else if (now.getTime() < dueDate.getTime()) {
      status = TenantStatus.TRIAL;
    } else if (now.getTime() < graceEndsAt.getTime()) {
      status = TenantStatus.GRACE;
    } else if (now.getTime() < archiveAt.getTime()) {
      status = TenantStatus.RESTRICTED;
    } else {
      status = TenantStatus.ARCHIVED;
    }

    if (status !== tenant.status) {
      await this.persistStatus(tenant, status, now);
    }

    return {
      status,
      periodStart,
      periodEnd,
      dueDate,
      trialEndsAt,
      graceEndsAt,
      archiveAt,
      daysUntilDue: Math.ceil((dueDate.getTime() - now.getTime()) / 86400000),
      billingRecord: record
        ? {
            id: record.id,
            status: record.status,
            amountDue: record.amountDue.toString(),
            activeStudentCount: record.activeStudentCount,
            pricePerStudent: record.pricePerStudent.toString(),
            confirmedAt: record.confirmedAt,
          }
        : null,
      canWrite: status === TenantStatus.TRIAL || status === TenantStatus.ACTIVE || status === TenantStatus.GRACE,
      canSendSms: status === TenantStatus.TRIAL || status === TenantStatus.ACTIVE || status === TenantStatus.GRACE,
    };
  }

  private async persistStatus(tenant: Tenant, status: TenantStatus, now: Date): Promise<void> {
    this.stateCache.delete(tenant.id);
    const data: Prisma.TenantUpdateInput = { status };
    if (status === TenantStatus.RESTRICTED && !tenant.restrictedAt) data.restrictedAt = now;
    if (status === TenantStatus.ARCHIVED && !tenant.archivedAt) data.archivedAt = now;
    if (status === TenantStatus.ACTIVE || status === TenantStatus.TRIAL) {
      data.restrictedAt = null;
      data.archivedAt = null;
    }
    await this.prisma.tenant.update({ where: { id: tenant.id }, data });
  }

  async assertWritable(tenantId: string): Promise<void> {
    const state = await this.getSubscriptionState(tenantId);
    if (!state.canWrite) throw new ForbiddenSubscriptionError(state.status);
  }

  async assertSmsAllowed(tenantId: string): Promise<void> {
    const state = await this.getSubscriptionState(tenantId);
    if (!state.canSendSms) throw new ForbiddenSubscriptionError(state.status);
  }
}
