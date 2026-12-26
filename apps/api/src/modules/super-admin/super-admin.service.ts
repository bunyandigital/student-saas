import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { BillingService } from '../billing/billing.service';
import { TenantsService } from '../tenants/tenants.service';
import { SetTenantStatusDto } from './dto/tenant-status.dto';

@Injectable()
export class SuperAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenants: TenantsService,
    private readonly billing: BillingService,
  ) {}

  async listTenants() {
    const tenants = await this.prisma.tenant.findMany({
      include: {
        users: { select: { id: true, email: true, fullName: true } },
        _count: { select: { students: true, classGroups: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const rows: Array<{
      id: string;
      name: string;
      status: string;
      createdAt: Date;
      owner: { id: string; email: string; fullName: string | null } | null;
      students: number;
      classGroups: number;
      periodStart: Date;
      dueDate: Date;
      daysUntilDue: number;
      billingRecord: {
        id: string;
        status: string;
        amountDue: string;
        activeStudentCount: number;
        pricePerStudent: string;
        confirmedAt: Date | null;
      } | null;
    }> = [];
    for (const tenant of tenants) {
      const state = await this.tenants.getSubscriptionState(tenant.id);
      rows.push({
        id: tenant.id,
        name: tenant.name,
        status: state.status,
        createdAt: tenant.createdAt,
        owner: tenant.users[0] ?? null,
        students: tenant._count.students,
        classGroups: tenant._count.classGroups,
        periodStart: state.periodStart,
        dueDate: state.dueDate,
        daysUntilDue: state.daysUntilDue,
        billingRecord: state.billingRecord,
      });
    }
    return rows;
  }

  async stats() {
    const tenants = await this.listTenants();
    const byStatus = tenants.reduce<Record<string, number>>((accumulator, tenant) => {
      accumulator[tenant.status] = (accumulator[tenant.status] ?? 0) + 1;
      return accumulator;
    }, {});
    const totalDue = tenants.reduce((sum, tenant) => sum + Number(tenant.billingRecord?.amountDue ?? 0), 0);
    return {
      tenants: tenants.length,
      byStatus,
      totalStudents: tenants.reduce((sum, tenant) => sum + tenant.students, 0),
      amountDueTotal: Number(totalDue.toFixed(2)),
      pendingConfirmations: tenants.filter((tenant) => tenant.billingRecord?.status === 'PENDING').length,
    };
  }

  async runBilling(now: Date = new Date()) {
    return this.billing.runSnapshotForAllTenants(now);
  }

  async confirmBilling(adminId: string, recordId: string) {
    return this.billing.confirmRecord(adminId, recordId);
  }

  async setTenantStatus(tenantId: string, dto: SetTenantStatusDto) {
    const tenant = await this.prisma.tenant.findUnique({ where: { id: tenantId } });
    if (!tenant) throw new NotFoundException('الحساب غير موجود');
    const data: Record<string, unknown> = { status: dto.status };
    if (dto.status === 'ACTIVE' || dto.status === 'TRIAL') {
      data.restrictedAt = null;
      data.archivedAt = null;
    }
    if (dto.status === 'RESTRICTED') data.restrictedAt = new Date();
    if (dto.status === 'ARCHIVED') data.archivedAt = new Date();
    const updated = await this.prisma.tenant.update({ where: { id: tenantId }, data });
    this.tenants.invalidateSubscriptionCache(tenantId);
    return updated;
  }
}
