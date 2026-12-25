import { ApiPropertyOptional } from '@nestjs/swagger';
import { StudentBillingCycleType, SmsMode } from '@prisma/client';
import { IsBoolean, IsEnum, IsInt, IsOptional, Max, Min } from 'class-validator';

export class UpdateTenantSettingsDto {
  @ApiPropertyOptional({ minimum: 0, maximum: 60 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(60)
  gracePeriodDays?: number;

  @ApiPropertyOptional({ minimum: 30, maximum: 3650 })
  @IsOptional()
  @IsInt()
  @Min(30)
  @Max(3650)
  archiveAfterRestrictedDays?: number;

  @ApiPropertyOptional({ enum: StudentBillingCycleType })
  @IsOptional()
  @IsEnum(StudentBillingCycleType)
  studentBillingCycleType?: StudentBillingCycleType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  blockAttendanceForUnpaidStudents?: boolean;

  @ApiPropertyOptional({ minimum: 0, maximum: 90 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(90)
  attendanceEditWindowDays?: number;

  @ApiPropertyOptional({ enum: SmsMode })
  @IsOptional()
  @IsEnum(SmsMode)
  smsMode?: SmsMode;
}
