import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { TenantStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { SUPER_ADMIN_ONLY_KEY } from '../decorators/super-admin.decorator';
import { AuthenticatedRequest, JwtSuperPayload, JwtUserPayload } from '../types/auth.types';

/**
 * Single global guard: tenant users and super admins are two separate token
 * namespaces, and tenantId is only ever read from the signed token (never from
 * the request body, params or query) — Architecture section 7.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = this.extractToken(request);
    if (!token) throw new UnauthorizedException('مطلوب تسجيل الدخول');

    const superOnly = this.reflector.getAllAndOverride<boolean>(SUPER_ADMIN_ONLY_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    const superPayload = await this.verify<JwtSuperPayload>(token, this.config.get<string>('auth.jwtSuperSecret'));
    if (superPayload?.typ === 'super') {
      const admin = await this.prisma.superAdminUser.findUnique({ where: { id: superPayload.sub } });
      if (!admin) throw new UnauthorizedException('جلسة الإدارة غير صالحة');
      request.admin = { adminId: admin.id, email: admin.email, fullName: admin.fullName };
      if (!superOnly) throw new ForbiddenException('جلسة الإدارة لا تستخدم مسارات المدرسين');
      return true;
    }

    if (superOnly) throw new ForbiddenException('هذا المسار مخصص لإدارة المنصة فقط');

    const payload = await this.verify<JwtUserPayload>(token, this.config.get<string>('auth.jwtSecret'));
    if (!payload || payload.typ !== 'user') throw new UnauthorizedException('جلسة غير صالحة');

    const user = await this.prisma.user.findUnique({ where: { id: payload.sub }, include: { tenant: true } });
    if (!user) throw new UnauthorizedException('المستخدم غير موجود');
    if (user.tenantId !== payload.tid) throw new UnauthorizedException('جلسة غير صالحة');
    if (user.tenant.status === TenantStatus.ARCHIVED) {
      throw new UnauthorizedException('هذا الحساب مؤرشف. تواصل مع إدارة المنصة');
    }

    request.auth = {
      userId: user.id,
      tenantId: user.tenantId,
      role: user.role,
      email: user.email,
      fullName: user.fullName,
      tenantName: user.tenant.name,
      tenantStatus: user.tenant.status,
    };
    return true;
  }

  private extractToken(request: AuthenticatedRequest): string | null {
    const header = request.headers?.authorization;
    if (!header) return null;
    const [scheme, value] = header.split(' ');
    return scheme?.toLowerCase() === 'bearer' && value ? value : null;
  }

  private async verify<T extends object>(token: string, secret: string | undefined): Promise<T | null> {
    try {
      return await this.jwt.verifyAsync<T>(token, { secret });
    } catch {
      return null;
    }
  }
}
