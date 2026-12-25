import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { DayOfWeek } from '@prisma/client';
import { ArrayUnique, IsArray, IsEnum, IsNumber, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

export class CreateClassGroupDto {
  @ApiProperty({ example: 'الصف الثالث الثانوي - السبت' })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name: string;

  @ApiProperty({ example: 350, description: 'سعر الاشتراك الشهري الافتراضي بالجنيه' })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100000)
  defaultMonthlyPrice: number;

  @ApiProperty({ enum: DayOfWeek, isArray: true, example: ['SATURDAY', 'TUESDAY'] })
  @IsArray()
  @ArrayUnique()
  @IsEnum(DayOfWeek, { each: true })
  sessionDays: DayOfWeek[];
}

export class UpdateClassGroupDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100000)
  defaultMonthlyPrice?: number;

  @ApiPropertyOptional({ enum: DayOfWeek, isArray: true })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsEnum(DayOfWeek, { each: true })
  sessionDays?: DayOfWeek[];
}
