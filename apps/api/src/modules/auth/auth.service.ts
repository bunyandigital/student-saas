import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../prisma/prisma.service';
import { TenantsService } from '../tenants/tenants.service';
import { ChangePasswordDto } from './dto/change-password.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

export interface AuthResult {
  accessToken: string;
  user: { id: string; email: string; fullName: string | null; role: string };
  tenant: { id: string; name: string; status: string; createdAt: Date };
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenants: TenantsService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  private get rounds(): number {
    return this.config.get<number>('auth.bcryptRounds') ?? 10;
  }

  async register(dto: RegisterDto): Promise<AuthResult> {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) throw new ConflictException('البريد الإلكتروني مستخدم بالفعل');

    const passwordHash = await bcrypt.hash(dto.password, this.rounds);
    const { tenant, userId } = await this.tenants.createWithOwner({
      tenantName: dto.tenantName.trim(),
      email,
      passwordHash,
      fullName: dto.fullName ?? null,
    });

    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    return {
      accessToken: this.signUserToken(user.id, tenant.id, user.role),
      user: { id: user.id, email: user.email, fullName: user.fullName, role: user.role },
      tenant: { id: tenant.id, name: tenant.name, status: tenant.status, createdAt: tenant.createdAt },
    };
  }

  async login(dto: LoginDto): Promise<AuthResult> {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email }, include: { tenant: true } });
    if (!user) throw new UnauthorizedException('بيانات الدخول غير صحيحة');

    const valid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!valid) throw new UnauthorizedException('بيانات الدخول غير صحيحة');

    if (user.tenant.status === 'ARCHIVED') {
      throw new UnauthorizedException('هذا الحساب مؤرشف. تواصل مع إدارة المنصة لإعادة التفعيل');
    }

    return {
      accessToken: this.signUserToken(user.id, user.tenantId, user.role),
      user: { id: user.id, email: user.email, fullName: user.fullName, role: user.role },
      tenant: {
        id: user.tenant.id,
        name: user.tenant.name,
        status: user.tenant.status,
        createdAt: user.tenant.createdAt,
      },
    };
  }

  async me(userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      include: { tenant: { include: { settings: true } } },
    });
    const subscription = await this.tenants.getSubscriptionState(user.tenantId);
    return {
      user: { id: user.id, email: user.email, fullName: user.fullName, role: user.role },
      tenant: { id: user.tenant.id, name: user.tenant.name, createdAt: user.tenant.createdAt },
      settings: user.tenant.settings,
      subscription,
    };
  }

  async changePassword(userId: string, dto: ChangePasswordDto): Promise<{ changed: true }> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    const valid = await bcrypt.compare(dto.currentPassword, user.passwordHash);
    if (!valid) throw new UnauthorizedException('كلمة المرور الحالية غير صحيحة');
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash: await bcrypt.hash(dto.newPassword, this.rounds) },
    });
    return { changed: true };
  }

  async superLogin(dto: LoginDto) {
    const email = dto.email.trim().toLowerCase();
    const admin = await this.prisma.superAdminUser.findUnique({ where: { email } });
    if (!admin) throw new UnauthorizedException('بيانات الدخول غير صحيحة');
    const valid = await bcrypt.compare(dto.password, admin.passwordHash);
    if (!valid) throw new UnauthorizedException('بيانات الدخول غير صحيحة');
    const accessToken = await this.jwt.signAsync(
      { sub: admin.id, typ: 'super' },
      {
        secret: this.config.get<string>('auth.jwtSuperSecret'),
        expiresIn: (this.config.get<string>('auth.jwtSuperExpiresIn') ?? '1d') as never,
      },
    );
    return {
      accessToken,
      admin: { id: admin.id, email: admin.email, fullName: admin.fullName },
    };
  }

  private signUserToken(userId: string, tenantId: string, role: string): string {
    return this.jwt.sign(
      { sub: userId, tid: tenantId, typ: 'user', role },
      {
        secret: this.config.get<string>('auth.jwtSecret'),
        expiresIn: (this.config.get<string>('auth.jwtExpiresIn') ?? '7d') as never,
      },
    );
  }
}
