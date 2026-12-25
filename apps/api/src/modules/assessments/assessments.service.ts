import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AUDIT_ACTIONS, AuditService } from '../audit/audit.service';
import { parseIsoDate } from '../../common/utils/dates';
import { PrismaService } from '../../prisma/prisma.service';
import {
  CreateAssessmentDto, CreateCategoryDto, SaveResultsDto, UpdateAssessmentDto, UpdateCategoryDto,
} from './dto/assessment.dto';

@Injectable()
export class AssessmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async listCategories(tenantId: string, classGroupId?: string) {
    return this.prisma.assessmentCategory.findMany({
      where: { tenantId, archivedAt: null, ...(classGroupId ? { classGroupId } : {}) },
      include: { _count: { select: { assessments: true } } },
      orderBy: { createdAt: 'asc' },
    });
  }

  async createCategory(tenantId: string, userId: string, dto: CreateCategoryDto) {
    const group = await this.prisma.classGroup.findFirst({ where: { id: dto.classGroupId, tenantId } });
    if (!group) throw new NotFoundException('المجموعة غير موجودة');
    if (group.archivedAt) throw new BadRequestException('المجموعة مؤرشفة');
    const category = await this.prisma.assessmentCategory.create({
      data: {
        tenantId,
        classGroupId: dto.classGroupId,
        name: dto.name,
        maxScore: new Prisma.Decimal(dto.maxScore),
        color: dto.color ?? null,
        icon: dto.icon ?? null,
        includeInStatistics: dto.includeInStatistics ?? true,
      },
    });
    await this.audit.log({
      tenantId, userId, entityType: 'ASSESSMENT_CATEGORY', entityId: category.id,
      action: AUDIT_ACTIONS.CREATED,
      newValue: { name: category.name, maxScore: category.maxScore.toString(), classGroupId: dto.classGroupId },
    });
    return category;
  }

  async updateCategory(tenantId: string, userId: string, id: string, dto: UpdateCategoryDto) {
    const current = await this.prisma.assessmentCategory.findFirst({ where: { id, tenantId } });
    if (!current) throw new NotFoundException('فئة التقييم غير موجودة');
    const updated = await this.prisma.assessmentCategory.update({
      where: { id },
      data: {
        name: dto.name ?? current.name,
        maxScore: dto.maxScore !== undefined ? new Prisma.Decimal(dto.maxScore) : current.maxScore,
        color: dto.color ?? current.color,
        icon: dto.icon ?? current.icon,
        includeInStatistics: dto.includeInStatistics ?? current.includeInStatistics,
      },
    });
    await this.audit.log({
      tenantId, userId, entityType: 'ASSESSMENT_CATEGORY', entityId: id,
      action: AUDIT_ACTIONS.UPDATED,
      oldValue: { name: current.name, maxScore: current.maxScore.toString() },
      newValue: { name: updated.name, maxScore: updated.maxScore.toString() },
    });
    return updated;
  }

  async archiveCategory(tenantId: string, userId: string, id: string) {
    const current = await this.prisma.assessmentCategory.findFirst({ where: { id, tenantId } });
    if (!current) throw new NotFoundException('فئة التقييم غير موجودة');
    const updated = await this.prisma.assessmentCategory.update({
      where: { id }, data: { archivedAt: new Date() },
    });
    await this.audit.log({
      tenantId, userId, entityType: 'ASSESSMENT_CATEGORY', entityId: id, action: AUDIT_ACTIONS.ARCHIVED,
      newValue: { archivedAt: updated.archivedAt },
    });
    return updated;
  }

  async restoreCategory(tenantId: string, userId: string, id: string) {
    const current = await this.prisma.assessmentCategory.findFirst({ where: { id, tenantId } });
    if (!current) throw new NotFoundException('فئة التقييم غير موجودة');
    const updated = await this.prisma.assessmentCategory.update({ where: { id }, data: { archivedAt: null } });
    await this.audit.log({
      tenantId, userId, entityType: 'ASSESSMENT_CATEGORY', entityId: id, action: AUDIT_ACTIONS.RESTORED,
      oldValue: { archivedAt: current.archivedAt }, newValue: { archivedAt: null },
    });
    return updated;
  }

  async listAssessments(tenantId: string, categoryId?: string, classGroupId?: string) {
    return this.prisma.assessment.findMany({
      where: {
        tenantId,
        archivedAt: null,
        ...(categoryId ? { categoryId } : {}),
        ...(classGroupId ? { category: { classGroupId } } : {}),
      },
      include: {
        category: { select: { id: true, name: true, maxScore: true, classGroupId: true } },
        _count: { select: { results: true } },
      },
      orderBy: [{ assessmentDate: 'desc' }, { createdAt: 'desc' }],
    });
  }

  async createAssessment(tenantId: string, userId: string, dto: CreateAssessmentDto) {
    const category = await this.prisma.assessmentCategory.findFirst({ where: { id: dto.categoryId, tenantId } });
    if (!category) throw new NotFoundException('فئة التقييم غير موجودة');
    if (category.archivedAt) throw new BadRequestException('فئة التقييم مؤرشفة');
    const assessment = await this.prisma.assessment.create({
      data: {
        tenantId,
        categoryId: dto.categoryId,
        name: dto.name,
        assessmentDate: dto.assessmentDate ? parseIsoDate(dto.assessmentDate) : null,
      },
      include: { category: { select: { id: true, name: true, maxScore: true } } },
    });
    await this.audit.log({
      tenantId, userId, entityType: 'ASSESSMENT', entityId: assessment.id, action: AUDIT_ACTIONS.CREATED,
      newValue: { name: assessment.name, categoryId: dto.categoryId },
    });
    return assessment;
  }

  async updateAssessment(tenantId: string, userId: string, id: string, dto: UpdateAssessmentDto) {
    const current = await this.prisma.assessment.findFirst({ where: { id, tenantId } });
    if (!current) throw new NotFoundException('التقييم غير موجود');
    const updated = await this.prisma.assessment.update({
      where: { id },
      data: {
        name: dto.name ?? current.name,
        assessmentDate: dto.assessmentDate ? parseIsoDate(dto.assessmentDate) : current.assessmentDate,
      },
    });
    await this.audit.log({
      tenantId, userId, entityType: 'ASSESSMENT', entityId: id, action: AUDIT_ACTIONS.UPDATED,
      oldValue: { name: current.name }, newValue: { name: updated.name },
    });
    return updated;
  }

  async archiveAssessment(tenantId: string, userId: string, id: string) {
    const current = await this.prisma.assessment.findFirst({ where: { id, tenantId } });
    if (!current) throw new NotFoundException('التقييم غير موجود');
    const updated = await this.prisma.assessment.update({ where: { id }, data: { archivedAt: new Date() } });
    await this.audit.log({
      tenantId, userId, entityType: 'ASSESSMENT', entityId: id, action: AUDIT_ACTIONS.ARCHIVED,
      newValue: { archivedAt: updated.archivedAt },
    });
    return updated;
  }

  async restoreAssessment(tenantId: string, userId: string, id: string) {
    const current = await this.prisma.assessment.findFirst({ where: { id, tenantId } });
    if (!current) throw new NotFoundException('التقييم غير موجود');
    const updated = await this.prisma.assessment.update({ where: { id }, data: { archivedAt: null } });
    await this.audit.log({
      tenantId, userId, entityType: 'ASSESSMENT', entityId: id, action: AUDIT_ACTIONS.RESTORED,
      oldValue: { archivedAt: current.archivedAt }, newValue: { archivedAt: null },
    });
    return updated;
  }

  async getResults(tenantId: string, assessmentId: string) {
    const assessment = await this.prisma.assessment.findFirst({
      where: { id: assessmentId, tenantId },
      include: {
        category: { include: { classGroup: { select: { id: true, name: true } } } },
        results: { where: { archivedAt: null }, include: { student: { select: { id: true, fullName: true } } } },
      },
    });
    if (!assessment) throw new NotFoundException('التقييم غير موجود');
    return assessment;
  }

  async saveResults(tenantId: string, userId: string, assessmentId: string, dto: SaveResultsDto) {
    const assessment = await this.prisma.assessment.findFirst({
      where: { id: assessmentId, tenantId },
      include: { category: true },
    });
    if (!assessment) throw new NotFoundException('التقييم غير موجود');
    const maxScore = Number(assessment.category.maxScore);

    for (const item of dto.results) {
      if (item.score > maxScore) {
        throw new BadRequestException('الدرجة أكبر من الدرجة النهائية للفئة (' + maxScore + ')');
      }
      const student = await this.prisma.student.findFirst({ where: { id: item.studentId, tenantId } });
      if (!student) throw new NotFoundException('طالب غير موجود');
      if (student.classGroupId !== assessment.category.classGroupId) {
        throw new BadRequestException('الطالب مش في مجموعة فئة التقييم');
      }
      await this.prisma.assessmentResult.upsert({
        where: { assessmentId_studentId: { assessmentId, studentId: item.studentId } },
        create: {
          tenantId, assessmentId, studentId: item.studentId, score: new Prisma.Decimal(item.score),
        },
        update: { score: new Prisma.Decimal(item.score), archivedAt: null },
      });
      await this.audit.log({
        tenantId, userId, entityType: 'ASSESSMENT_RESULT', entityId: assessmentId,
        action: AUDIT_ACTIONS.UPDATED,
        newValue: { assessmentId, studentId: item.studentId, score: item.score },
      });
    }
    return this.getResults(tenantId, assessmentId);
  }

  /** Cumulative average per category — simple aggregation only (PRD 5.6). */
  async studentStatistics(tenantId: string, studentId: string) {
    const student = await this.prisma.student.findFirst({ where: { id: studentId, tenantId } });
    if (!student) throw new NotFoundException('الطالب غير موجود');

    const results = await this.prisma.assessmentResult.findMany({
      where: { tenantId, studentId, archivedAt: null, assessment: { archivedAt: null } },
      include: {
        assessment: {
          include: { category: { select: { id: true, name: true, maxScore: true, includeInStatistics: true } } },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const byCategory = new Map<string, {
      categoryId: string; categoryName: string; maxScore: number; count: number; sum: number; percentage: number;
    }>();

    results.forEach((result) => {
      const category = result.assessment.category;
      if (!category.includeInStatistics) return;
      const entry = byCategory.get(category.id) ?? {
        categoryId: category.id,
        categoryName: category.name,
        maxScore: Number(category.maxScore),
        count: 0,
        sum: 0,
        percentage: 0,
      };
      entry.count += 1;
      entry.sum += Number(result.score);
      entry.percentage = entry.maxScore > 0 ? Number(((entry.sum / entry.count / entry.maxScore) * 100).toFixed(1)) : 0;
      byCategory.set(category.id, entry);
    });

    return {
      categories: Array.from(byCategory.values()).map((entry) => ({
        ...entry,
        average: Number((entry.sum / entry.count).toFixed(2)),
      })),
      recent: results.slice(0, 10).map((result) => ({
        id: result.id,
        assessment: result.assessment.name,
        category: result.assessment.category.name,
        score: result.score.toString(),
        maxScore: result.assessment.category.maxScore.toString(),
        date: result.assessment.assessmentDate ?? result.createdAt,
      })),
      totalResults: results.length,
    };
  }
}
