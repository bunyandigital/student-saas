import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BillingRecord, Prisma } from '@prisma/client';
import { computeBillingPeriod } from '../../common/utils/billing-period';
import { PrismaService } from '../../prisma/prisma.service';
import { PaymentsService } from '../payments/payments.service';
import { TenantsService } from '../tenants/tenants.service';

@Injectable()
export class BillingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly tenants: TenantsService,
    private readonly payments: PaymentsService,
  ) {}

  private get timezone(): string {
    return this.config.get<string>('business.timezone') ?? 'Africa/Cairo';
  }

  private get pricePerStudent(): number {
    return this.config.get<number>('business.pricePerActiveStudent') ?? 1;
  }

  /**
   * Snapshot billing (PRD 5.3.b): once a period becomes due, the active-student
   * count is frozen into a BillingRecord and never recalculated.
   */
  async ensureRecordForCurrentPeriod(tenantId: string, now: Date = new Date()): Promise<BillingRecord | null> {
    const tenant = await this.tenants.findByIdOrFail(tenantId);
    const state = await this.tenants.getSubscriptionState(tenantId, now);
    if (now.getTime() < state.dueDate.getTime()) return null;

    const existing = await this.prisma.billingRecord.findUnique({
      where: { tenantId_periodStart: { tenantId, periodStart: state.periodStart } },
    });
    if (existing) return existing;

    const activeStudentCount = await this.payments.countActiveStudentsForPeriod(
      tenantId,
      state.periodStart,
      state.periodEnd,
    );
    const price = new Prisma.Decimal(this.pricePerStudent);
    const amountDue = price.mul(activeStudentCount);

    try {
      const created = await this.prisma.billingRecord.create({
        data: {
          tenantId: tenant.id,
          periodStart: state.periodStart,
          periodEnd: state.periodEnd,
          activeStudentCount,
          pricePerStudent: price,
          amountDue,
        },
      });
      this.tenants.invalidateSubscriptionCache(tenantId);
      return created;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        return this.prisma.billingRecord.findUnique({
          where: { tenantId_periodStart: { tenantId, periodStart: state.periodStart } },
        });
      }
      throw error;
    }
  }

  async overview(tenantId: string, now: Date = new Date()) {
    const record = await this.ensureRecordForCurrentPeriod(tenantId, now);
    const state = await this.tenants.getSubscriptionState(tenantId, now);
    const { periodStart, periodEnd, isFirstPeriod } = computeBillingPeriod(
      (await this.tenants.findByIdOrFail(tenantId)).createdAt,
      now,
      this.timezone,
    );
    const liveActiveCount = await this.payments.countActiveStudentsForPeriod(tenantId, periodStart, periodEnd);
    return {
      status: state.status,
      pricePerStudent: this.pricePerStudent,
      currentPeriod: { start: periodStart, end: periodEnd, isFirstPeriod },
      dueDate: state.dueDate,
      trialEndsAt: state.trialEndsAt,
      graceEndsAt: state.graceEndsAt,
      archiveAt: state.archiveAt,
      daysUntilDue: state.daysUntilDue,
      liveActiveStudentCount: liveActiveCount,
      amountDueNow: Number((liveActiveCount * this.pricePerStudent).toFixed(2)),
      currentRecord: record
        ? {
            id: record.id,
            status: record.status,
            periodStart: record.periodStart,
            periodEnd: record.periodEnd,
            activeStudentCount: record.activeStudentCount,
            amountDue: record.amountDue.toString(),
            confirmedAt: record.confirmedAt,
          }
        : null,
    };
  }

  async listRecords(tenantId: string) {
    return this.prisma.billingRecord.findMany({ where: { tenantId }, orderBy: { periodStart: 'desc' } });
  }

  async runSnapshotForAllTenants(now: Date = new Date()) {
    const tenants = await this.prisma.tenant.findMany({ select: { id: true, name: true, status: true } });
    const results: Array<{ tenantId: string; name: string; created: boolean; amountDue?: string }> = [];
    for (const tenant of tenants) {
      if (tenant.status === 'ARCHIVED') {
        results.push({ tenantId: tenant.id, name: tenant.name, created: false });
        continue;
      }
      const record = await this.ensureRecordForCurrentPeriod(tenant.id, now);
      results.push({
        tenantId: tenant.id,
        name: tenant.name,
        created: Boolean(record),
        amountDue: record?.amountDue.toString(),
      });
    }
    return { runAt: now, tenants: results };
  }

  async confirmRecord(adminId: string, recordId: string) {
    const record = await this.prisma.billingRecord.findUnique({ where: { id: recordId } });
    if (!record) throw new NotFoundException('سجل الفاتورة غير موجود');
    const updated = await this.prisma.billingRecord.update({
      where: { id: recordId },
      data: { status: 'CONFIRMED', confirmedAt: new Date(), confirmedByAdminId: adminId },
    });
    const tenant = await this.prisma.tenant.findUniqueOrThrow({ where: { id: record.tenantId } });
    if (tenant.status === 'ARCHIVED') {
      await this.prisma.tenant.update({
        where: { id: tenant.id },
        data: { status: 'ACTIVE', archivedAt: null, restrictedAt: null },
      });
    }
    this.tenants.invalidateSubscriptionCache(record.tenantId);
    return updated;
  }
}
