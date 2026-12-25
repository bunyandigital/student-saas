import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, Student } from '@prisma/client';
import { AUDIT_ACTIONS, AuditService } from '../audit/audit.service';
import { paginated, resolvePagination } from '../../common/utils/pagination';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateStudentDto } from './dto/create-student.dto';
import { ListStudentsDto } from './dto/list-students.dto';
import { UpdateStudentDto } from './dto/update-student.dto';

export const STUDENT_INCLUDE = {
  classGroup: { select: { id: true, name: true, defaultMonthlyPrice: true, archivedAt: true } },
  guardian: {
    select: {
      id: true,
      fullName: true,
      archivedAt: true,
      phones: {
        where: { archivedAt: null },
        orderBy: [{ isPrimary: 'desc' as const }, { createdAt: 'asc' as const }],
      },
    },
  },
};

@Injectable()
export class StudentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(tenantId: string, query: ListStudentsDto) {
    const { page, limit, skip, take } = resolvePagination(query);
    const where: Prisma.StudentWhereInput = {
      tenantId,
      archivedAt: query.includeArchived === 'true' ? { not: null } : null,
      ...(query.classGroupId ? { classGroupId: query.classGroupId } : {}),
      ...(query.search
        ? {
            OR: [
              { fullName: { contains: query.search, mode: 'insensitive' } },
              { guardian: { fullName: { contains: query.search, mode: 'insensitive' } } },
              { guardian: { phones: { some: { phoneNumber: { contains: query.search } } } } },
            ],
          }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.student.findMany({
        where,
        include: STUDENT_INCLUDE,
        orderBy: { fullName: 'asc' },
        skip,
        take,
      }),
      this.prisma.student.count({ where }),
    ]);

    return paginated(items, total, page, limit);
  }

  async findOne(tenantId: string, id: string) {
    const student = await this.prisma.student.findFirst({
      where: { id, tenantId },
      include: STUDENT_INCLUDE,
    });
    if (!student) throw new NotFoundException('الطالب غير موجود');
    return student;
  }

  async create(tenantId: string, userId: string, dto: CreateStudentDto): Promise<Student> {
    await this.assertGroupAssignable(tenantId, dto.classGroupId);

    if (!dto.guardianId && !dto.guardian) {
      throw new BadRequestException('لازم تحدد ولي أمر موجود أو تنشئ واحد جديد');
    }

    return this.prisma.$transaction(async (tx) => {
      let guardianId = dto.guardianId;

      if (!guardianId && dto.guardian) {
        const guardian = await tx.guardian.create({
          data: {
            tenantId,
            fullName: dto.guardian.fullName,
            phones: {
              create: (dto.guardian.phones ?? []).map((phone, index) => ({
                tenantId,
                phoneNumber: phone.phoneNumber.trim(),
                label: phone.label ?? null,
                isPrimary: phone.isPrimary ?? index === 0,
              })),
            },
          },
        });
        guardianId = guardian.id;
        await this.audit.log(
          {
            tenantId,
            userId,
            entityType: 'GUARDIAN',
            entityId: guardian.id,
            action: AUDIT_ACTIONS.CREATED,
            newValue: { fullName: guardian.fullName },
          },
          tx,
        );
      } else if (guardianId) {
        const guardian = await tx.guardian.findFirst({ where: { id: guardianId, tenantId } });
        if (!guardian) throw new NotFoundException('ولي الأمر غير موجود');
      }

      const created = await tx.student.create({
        data: {
          tenantId,
          fullName: dto.fullName,
          classGroupId: dto.classGroupId,
          guardianId: guardianId as string,
        },
        include: STUDENT_INCLUDE,
      });

      await this.audit.log(
        {
          tenantId,
          userId,
          entityType: 'STUDENT',
          entityId: created.id,
          action: AUDIT_ACTIONS.CREATED,
          newValue: { fullName: created.fullName, classGroupId: created.classGroupId, guardianId: created.guardianId },
        },
        tx,
      );
      return created;
    });
  }

  async update(tenantId: string, userId: string, id: string, dto: UpdateStudentDto) {
    const current = await this.findOne(tenantId, id);
    if (current.archivedAt) throw new BadRequestException('الطالب مؤرشف. أعد تفعيله أولًا');

    if (dto.classGroupId && dto.classGroupId !== current.classGroupId) {
      await this.assertGroupAssignable(tenantId, dto.classGroupId);
    }
    if (dto.guardianId) {
      const guardian = await this.prisma.guardian.findFirst({ where: { id: dto.guardianId, tenantId } });
      if (!guardian) throw new NotFoundException('ولي الأمر غير موجود');
    }

    const updated = await this.prisma.student.update({
      where: { id: current.id },
      data: {
        fullName: dto.fullName ?? current.fullName,
        classGroupId: dto.classGroupId ?? current.classGroupId,
        guardianId: dto.guardianId ?? current.guardianId,
      },
      include: STUDENT_INCLUDE,
    });

    await this.audit.log({
      tenantId,
      userId,
      entityType: 'STUDENT',
      entityId: updated.id,
      action: AUDIT_ACTIONS.UPDATED,
      oldValue: {
        fullName: current.fullName,
        classGroupId: current.classGroupId,
        guardianId: current.guardianId,
      },
      newValue: {
        fullName: updated.fullName,
        classGroupId: updated.classGroupId,
        guardianId: updated.guardianId,
      },
    });

    return updated;
  }

  async archive(tenantId: string, userId: string, id: string, reason?: string) {
    const current = await this.findOne(tenantId, id);
    if (current.archivedAt) return current;
    const updated = await this.prisma.student.update({
      where: { id: current.id },
      data: { archivedAt: new Date() },
      include: STUDENT_INCLUDE,
    });
    await this.audit.log({
      tenantId,
      userId,
      entityType: 'STUDENT',
      entityId: updated.id,
      action: AUDIT_ACTIONS.ARCHIVED,
      oldValue: { archivedAt: null },
      newValue: { archivedAt: updated.archivedAt },
      reason: reason ?? null,
    });
    return updated;
  }

  async restore(tenantId: string, userId: string, id: string) {
    const current = await this.findOne(tenantId, id);
    if (!current.archivedAt) return current;
    await this.assertGroupAssignable(tenantId, current.classGroupId);
    const updated = await this.prisma.student.update({
      where: { id: current.id },
      data: { archivedAt: null },
      include: STUDENT_INCLUDE,
    });
    await this.audit.log({
      tenantId,
      userId,
      entityType: 'STUDENT',
      entityId: updated.id,
      action: AUDIT_ACTIONS.RESTORED,
      oldValue: { archivedAt: current.archivedAt },
      newValue: { archivedAt: null },
    });
    return updated;
  }

  private async assertGroupAssignable(tenantId: string, classGroupId: string): Promise<void> {
    const group = await this.prisma.classGroup.findFirst({ where: { id: classGroupId, tenantId } });
    if (!group) throw new NotFoundException('المجموعة غير موجودة');
    if (group.archivedAt) {
      throw new ConflictException('المجموعة مؤرشفة: لا يمكن إضافة أو نقل طلاب إليها');
    }
  }
}
