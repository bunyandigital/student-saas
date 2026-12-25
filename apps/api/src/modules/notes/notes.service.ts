import { Injectable, NotFoundException } from '@nestjs/common';
import { AUDIT_ACTIONS, AuditService } from '../audit/audit.service';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class NotesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(tenantId: string, studentId: string) {
    const student = await this.prisma.student.findFirst({ where: { id: studentId, tenantId } });
    if (!student) throw new NotFoundException('الطالب غير موجود');
    return this.prisma.note.findMany({
      where: { tenantId, studentId },
      include: { authorUser: { select: { id: true, fullName: true, email: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async create(tenantId: string, userId: string, studentId: string, content: string) {
    const student = await this.prisma.student.findFirst({ where: { id: studentId, tenantId } });
    if (!student) throw new NotFoundException('الطالب غير موجود');
    const note = await this.prisma.note.create({
      data: { tenantId, studentId, authorUserId: userId, content },
      include: { authorUser: { select: { id: true, fullName: true } } },
    });
    await this.audit.log({
      tenantId, userId, entityType: 'NOTE', entityId: note.id, action: AUDIT_ACTIONS.CREATED,
      newValue: { studentId, content },
    });
    return note;
  }

  async update(tenantId: string, userId: string, noteId: string, content: string) {
    const current = await this.prisma.note.findFirst({ where: { id: noteId, tenantId } });
    if (!current) throw new NotFoundException('الملاحظة غير موجودة');
    const updated = await this.prisma.note.update({ where: { id: noteId }, data: { content } });
    await this.audit.log({
      tenantId, userId, entityType: 'NOTE', entityId: noteId, action: AUDIT_ACTIONS.UPDATED,
      oldValue: { content: current.content }, newValue: { content: updated.content },
    });
    return updated;
  }
}
