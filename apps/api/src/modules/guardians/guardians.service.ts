import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AUDIT_ACTIONS, AuditService } from '../audit/audit.service';
import { paginated, resolvePagination } from '../../common/utils/pagination';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateGuardianDto, GuardianPhoneDto, UpdateGuardianDto } from './dto/guardian.dto';

const GUARDIAN_INCLUDE = {
  phones: { orderBy: [{ isPrimary: 'desc' as const }, { createdAt: 'asc' as const }] },
  students: { where: { archivedAt: null }, select: { id: true, fullName: true } },
};

@Injectable()
export class GuardiansService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(tenantId: string, query: { search?: string; includeArchived?: string; page?: string; limit?: string }) {
    const { page, limit, skip, take } = resolvePagination(query);
    const where: Prisma.GuardianWhereInput = {
      tenantId,
      archivedAt: query.includeArchived === 'true' ? { not: null } : null,
      ...(query.search
        ? {
            OR: [
              { fullName: { contains: query.search, mode: 'insensitive' } },
              { phones: { some: { phoneNumber: { contains: query.search } } } },
            ],
          }
        : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.guardian.findMany({ where, include: GUARDIAN_INCLUDE, orderBy: { fullName: 'asc' }, skip, take }),
      this.prisma.guardian.count({ where }),
    ]);
    return paginated(items, total, page, limit);
  }

  async findOne(tenantId: string, id: string) {
    const guardian = await this.prisma.guardian.findFirst({
      where: { id, tenantId },
      include: {
        ...GUARDIAN_INCLUDE,
        students: { select: { id: true, fullName: true, archivedAt: true, classGroup: { select: { name: true } } } },
      },
    });
    if (!guardian) throw new NotFoundException('ولي الأمر غير موجود');
    return guardian;
  }

  async create(tenantId: string, userId: string, dto: CreateGuardianDto) {
    const guardian = await this.prisma.guardian.create({
      data: {
        tenantId,
        fullName: dto.fullName,
        phones: {
          create: (dto.phones ?? []).map((phone, index) => ({
            tenantId,
            phoneNumber: phone.phoneNumber.trim(),
            label: phone.label ?? null,
            isPrimary: phone.isPrimary ?? index === 0,
          })),
        },
      },
      include: GUARDIAN_INCLUDE,
    });
    await this.audit.log({
      tenantId,
      userId,
      entityType: 'GUARDIAN',
      entityId: guardian.id,
      action: AUDIT_ACTIONS.CREATED,
      newValue: { fullName: guardian.fullName },
    });
    return guardian;
  }

  async update(tenantId: string, userId: string, id: string, dto: UpdateGuardianDto) {
    const current = await this.findOne(tenantId, id);
    const updated = await this.prisma.guardian.update({
      where: { id: current.id },
      data: { fullName: dto.fullName ?? current.fullName },
      include: GUARDIAN_INCLUDE,
    });
    await this.audit.log({
      tenantId,
      userId,
      entityType: 'GUARDIAN',
      entityId: updated.id,
      action: AUDIT_ACTIONS.UPDATED,
      oldValue: { fullName: current.fullName },
      newValue: { fullName: updated.fullName },
    });
    return updated;
  }

  async archive(tenantId: string, userId: string, id: string, reason?: string) {
    const current = await this.findOne(tenantId, id);
    const activeStudents = current.students.filter((student) => !student.archivedAt);
    if (activeStudents.length > 0) {
      throw new ConflictException(
        `لا يمكن أرشفة ولي أمر مرتبط بـ ${activeStudents.length} طالب نشط. انقل الطلاب أو أرشفهم أولًا`,
      );
    }
    const updated = await this.prisma.guardian.update({
      where: { id: current.id },
      data: { archivedAt: new Date() },
      include: GUARDIAN_INCLUDE,
    });
    await this.audit.log({
      tenantId,
      userId,
      entityType: 'GUARDIAN',
      entityId: updated.id,
      action: AUDIT_ACTIONS.ARCHIVED,
      newValue: { archivedAt: updated.archivedAt },
      reason: reason ?? null,
    });
    return updated;
  }

  async restore(tenantId: string, userId: string, id: string) {
    const current = await this.findOne(tenantId, id);
    const updated = await this.prisma.guardian.update({
      where: { id: current.id },
      data: { archivedAt: null },
      include: GUARDIAN_INCLUDE,
    });
    await this.audit.log({
      tenantId,
      userId,
      entityType: 'GUARDIAN',
      entityId: updated.id,
      action: AUDIT_ACTIONS.RESTORED,
      oldValue: { archivedAt: current.archivedAt },
      newValue: { archivedAt: null },
    });
    return updated;
  }

  async addPhone(tenantId: string, userId: string, guardianId: string, dto: GuardianPhoneDto) {
    const guardian = await this.findOne(tenantId, guardianId);
    if (dto.isPrimary) {
      await this.prisma.guardianPhone.updateMany({
        where: { guardianId: guardian.id, isPrimary: true },
        data: { isPrimary: false },
      });
    }
    const phone = await this.prisma.guardianPhone.create({
      data: {
        tenantId,
        guardianId: guardian.id,
        phoneNumber: dto.phoneNumber.trim(),
        label: dto.label ?? null,
        isPrimary: dto.isPrimary ?? guardian.phones.filter((item) => !item.archivedAt).length === 0,
      },
    });
    await this.audit.log({
      tenantId,
      userId,
      entityType: 'GUARDIAN_PHONE',
      entityId: phone.id,
      action: AUDIT_ACTIONS.CREATED,
      newValue: { phoneNumber: phone.phoneNumber, isPrimary: phone.isPrimary },
    });
    return phone;
  }

  async setPrimaryPhone(tenantId: string, userId: string, guardianId: string, phoneId: string) {
    const guardian = await this.findOne(tenantId, guardianId);
    const phone = guardian.phones.find((item) => item.id === phoneId);
    if (!phone) throw new NotFoundException('الرقم غير موجود');
    await this.prisma.$transaction([
      this.prisma.guardianPhone.updateMany({
        where: { guardianId: guardian.id, isPrimary: true },
        data: { isPrimary: false },
      }),
      this.prisma.guardianPhone.update({ where: { id: phoneId }, data: { isPrimary: true } }),
    ]);
    await this.audit.log({
      tenantId,
      userId,
      entityType: 'GUARDIAN_PHONE',
      entityId: phoneId,
      action: AUDIT_ACTIONS.UPDATED,
      newValue: { isPrimary: true },
    });
    return this.prisma.guardianPhone.findUniqueOrThrow({ where: { id: phoneId } });
  }

  async archivePhone(tenantId: string, userId: string, guardianId: string, phoneId: string) {
    const guardian = await this.findOne(tenantId, guardianId);
    const phone = guardian.phones.find((item) => item.id === phoneId);
    if (!phone) throw new NotFoundException('الرقم غير موجود');
    const archived = await this.prisma.guardianPhone.update({
      where: { id: phoneId },
      data: { archivedAt: new Date(), isPrimary: false },
    });
    await this.audit.log({
      tenantId,
      userId,
      entityType: 'GUARDIAN_PHONE',
      entityId: phoneId,
      action: AUDIT_ACTIONS.ARCHIVED,
      newValue: { archivedAt: archived.archivedAt },
    });
    return archived;
  }
}
