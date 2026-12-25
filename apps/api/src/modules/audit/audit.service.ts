import { Injectable } from '@nestjs/common';
import { AuditEntityType, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

export const AUDIT_ACTIONS = {
  CREATED: 'CREATED',
  UPDATED: 'UPDATED',
  ARCHIVED: 'ARCHIVED',
  RESTORED: 'RESTORED',
  STATUS_CHANGED: 'STATUS_CHANGED',
  FINALIZED: 'FINALIZED',
  REOPENED: 'REOPENED',
  MARKED_PAID: 'MARKED_PAID',
} as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[keyof typeof AUDIT_ACTIONS];

export interface AuditEntry {
  tenantId: string;
  userId: string;
  entityType: AuditEntityType;
  entityId: string;
  action: AuditAction | string;
  oldValue?: Prisma.InputJsonValue | null;
  newValue?: Prisma.InputJsonValue | null;
  reason?: string | null;
}

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async log(entry: AuditEntry, tx?: Prisma.TransactionClient): Promise<void> {
    const client = tx ?? this.prisma;
    await client.auditLog.create({
      data: {
        tenantId: entry.tenantId,
        userId: entry.userId,
        entityType: entry.entityType,
        entityId: entry.entityId,
        action: entry.action,
        oldValue: entry.oldValue ?? Prisma.JsonNull,
        newValue: entry.newValue ?? Prisma.JsonNull,
        reason: entry.reason ?? null,
      },
    });
  }

  async list(tenantId: string, params: { entityType?: AuditEntityType; entityId?: string; limit?: number }) {
    return this.prisma.auditLog.findMany({
      where: {
        tenantId,
        ...(params.entityType ? { entityType: params.entityType } : {}),
        ...(params.entityId ? { entityId: params.entityId } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: Math.min(params.limit ?? 50, 200),
      include: { user: { select: { id: true, email: true, fullName: true } } },
    });
  }
}
