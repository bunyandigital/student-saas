import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import configuration from './config/configuration';
import { AuthGuard } from './common/guards/auth.guard';
import { RateLimitGuard } from './common/guards/rate-limit.guard';
import { RateLimitService } from './common/services/rate-limit.service';
import { HealthModule } from './health/health.module';
import { PrismaModule } from './prisma/prisma.module';
import { AuditModule } from './modules/audit/audit.module';
import { AuthModule } from './modules/auth/auth.module';
import { TenantsModule } from './modules/tenants/tenants.module';
import { ClassGroupsModule } from './modules/class-groups/class-groups.module';
import { GuardiansModule } from './modules/guardians/guardians.module';
import { StudentsModule } from './modules/students/students.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { BillingModule } from './modules/billing/billing.module';
import { AttendanceModule } from './modules/attendance/attendance.module';
import { SmsModule } from './modules/sms/sms.module';
import { SuperAdminModule } from './modules/super-admin/super-admin.module';
import { AssessmentsModule } from './modules/assessments/assessments.module';
import { NotesModule } from './modules/notes/notes.module';
import { ReportsModule } from './modules/reports/reports.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, load: [configuration], envFilePath: ['.env', '../../.env'] }),
    JwtModule.register({ global: true }),
    PrismaModule,
    AuditModule,
    TenantsModule,
    AuthModule,
    StudentsModule,
    GuardiansModule,
    ClassGroupsModule,
    PaymentsModule,
    BillingModule,
    AttendanceModule,
    SmsModule,
    SuperAdminModule,
    AssessmentsModule,
    NotesModule,
    ReportsModule,
    HealthModule,
  ],
  providers: [
    RateLimitService,
    { provide: APP_GUARD, useClass: RateLimitGuard },
    { provide: APP_GUARD, useClass: AuthGuard },
  ],
})
export class AppModule {}
