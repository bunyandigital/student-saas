import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AUDIT_ACTIONS, AuditService } from '../audit/audit.service';
import { paginated, resolvePagination } from '../../common/utils/pagination';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateClassGroupDto, UpdateClassGroupDto } from './dto/class-group.dto';

const GROUP_INCLUDE = {
  sessionDays: { orderBy: { dayOfWeek: 'asc' as const } },
  _count: { select: { students: true, assessmentCategories: true } },
};

@Injectable()
export class ClassGroupsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(tenantId: string, query: { search?: string; includeArchived?: string; page?: string; limit?: string }) {
    const { page, limit, skip, take } = resolvePagination(query);
    const where: Prisma.ClassGroupWhereInput = {
      tenantId,
      archivedAt: query.includeArchived === 'true' ? { not: null } : null,
      ...(query.search ? { name: { contains: query.search, mode: 'insensitive' } } : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.classGroup.findMany({ where, include: GROUP_INCLUDE, orderBy: { name: 'asc' }, skip, take }),
      this.prisma.classGroup.count({ where }),
    ]);
    return paginated(items, total, page, limit);
  }

  async findOne(tenantId: string, id: string) {
    const group = await this.prisma.classGroup.findFirst({
      where: { id, tenantId },
      include: {
        ...GROUP_INCLUDE,
        students: {
          where: { archivedAt: null },
          select: { id: true, fullName: true, guardian: { select: { id: true, fullName: true } } },
          orderBy: { fullName: 'asc' },
        },
      },
    });
    if (!group) throw new NotFoundException('المجموعة غير موجودة');
    return group;
  }

  async create(tenantId: string, userId: string, dto: CreateClassGroupDto) {
    const group = await this.prisma.classGroup.create({
      data: {
        tenantId,
        name: dto.name,
        defaultMonthlyPrice: dto.defaultMonthlyPrice,
        sessionDays: {
          create: (dto.sessionDays ?? []).map((dayOfWeek) => ({ tenantId, dayOfWeek })),
        },
      },
      include: GROUP_INCLUDE,
    });
    await this.audit.log({
      tenantId,
      userId,
      entityType: 'CLASS_GROUP',
      entityId: group.id,
      action: AUDIT_ACTIONS.CREATED,
      newValue: { name: group.name, defaultMonthlyPrice: group.defaultMonthlyPrice.toString(), days: dto.sessionDays },
    });
    return group;
  }

  async update(tenantId: string, userId: string, id: string, dto: UpdateClassGroupDto) {
    const current = await this.findOne(tenantId, id);
    const updated = await this.prisma.$transaction(async (tx) => {
      if (dto.sessionDays) {
        await tx.classGroupSessionDay.deleteMany({ where: { classGroupId: current.id } });
        if (dto.sessionDays.length > 0) {
          await tx.classGroupSessionDay.createMany({
            data: dto.sessionDays.map((dayOfWeek) => ({ tenantId, classGroupId: current.id, dayOfWeek })),
          });
        }
      }
      return tx.classGroup.update({
        where: { id: current.id },
        data: {
          name: dto.name ?? current.name,
          defaultMonthlyPrice: dto.defaultMonthlyPrice ?? current.defaultMonthlyPrice,
        },
        include: GROUP_INCLUDE,
      });
    });

    await this.audit.log({
      tenantId,
      userId,
      entityType: 'CLASS_GROUP',
      entityId: updated.id,
      action: AUDIT_ACTIONS.UPDATED,
      oldValue: { name: current.name, defaultMonthlyPrice: current.defaultMonthlyPrice.toString() },
      newValue: { name: updated.name, defaultMonthlyPrice: updated.defaultMonthlyPrice.toString() },
    });
    return updated;
  }

  async archive(tenantId: string, userId: string, id: string, reason?: string) {
    const current = await this.findOne(tenantId, id);
    if (current.archivedAt) return current;
    const updated = await this.prisma.classGroup.update({
      where: { id: current.id },
      data: { archivedAt: new Date() },
      include: GROUP_INCLUDE,
    });
    await this.audit.log({
      tenantId,
      userId,
      entityType: 'CLASS_GROUP',
      entityId: updated.id,
      action: AUDIT_ACTIONS.ARCHIVED,
      newValue: { archivedAt: updated.archivedAt },
      reason: reason ?? null,
    });
    return updated;
  }

  async restore(tenantId: string, userId: string, id: string) {
    const current = await this.findOne(tenantId, id);
    const updated = await this.prisma.classGroup.update({
      where: { id: current.id },
      data: { archivedAt: null },
      include: GROUP_INCLUDE,
    });
    await this.audit.log({
      tenantId,
      userId,
      entityType: 'CLASS_GROUP',
      entityId: updated.id,
      action: AUDIT_ACTIONS.RESTORED,
      oldValue: { archivedAt: current.archivedAt },
      newValue: { archivedAt: null },
    });
    return updated;
  }

  async findGroupsWithSessionOn(tenantId: string, dayOfWeek: string) {
    return this.prisma.classGroup.findMany({
      where: { tenantId, archivedAt: null, sessionDays: { some: { dayOfWeek: dayOfWeek as never } } },
      include: GROUP_INCLUDE,
      orderBy: { name: 'asc' },
    });
  }
}
