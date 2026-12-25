import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AttendanceStatus } from '@prisma/client';
import { IsBoolean, IsEnum, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class OpenSessionDto {
  @ApiProperty()
  @IsUUID()
  classGroupId: string;

  @ApiPropertyOptional({ example: '2026-12-25', description: 'تاريخ الحصة (YYYY-MM-DD) بتوقيت القاهرة' })
  @IsOptional()
  @IsString()
  date?: string;

  @ApiPropertyOptional({ description: 'تأكيد تسجيل حضور في يوم غير موجود بجدول المجموعة' })
  @IsOptional()
  @IsBoolean()
  confirmOffSchedule?: boolean;
}

export class MarkAttendanceDto {
  @ApiProperty()
  @IsUUID()
  studentId: string;

  @ApiProperty({ enum: AttendanceStatus })
  @IsEnum(AttendanceStatus)
  status: AttendanceStatus;
}

export class FinalizeSessionDto {
  @ApiPropertyOptional({ description: 'تسجيل الغائبين تلقائيًا لكل من لم يُسجَّل' })
  @IsOptional()
  @IsBoolean()
  markMissingAsAbsent?: boolean;
}

export class ReopenSessionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;
}
