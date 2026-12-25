import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNumber, IsOptional, IsString, IsUUID, Max, Min } from 'class-validator';

export class MarkPaidDto {
  @ApiProperty()
  @IsUUID()
  studentId: string;

  @ApiPropertyOptional({ description: 'المبلغ. لو مش محدد يستخدم سعر المجموعة الافتراضي' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100000)
  amount?: number;

  @ApiPropertyOptional({ description: 'بداية الدورة (ISO). الافتراضي الدورة الحالية للطالب' })
  @IsOptional()
  @IsString()
  cyclePeriodStart?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  note?: string;
}
