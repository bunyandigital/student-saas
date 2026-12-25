import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsArray, IsOptional, IsString, IsUUID, MaxLength, MinLength, ValidateNested } from 'class-validator';

export class InlineGuardianPhoneDto {
  @ApiProperty({ example: '01012345678' })
  @IsString()
  @MinLength(7)
  @MaxLength(20)
  phoneNumber: string;

  @ApiPropertyOptional({ example: 'الأب' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  label?: string;

  @ApiPropertyOptional()
  @IsOptional()
  isPrimary?: boolean;
}

export class InlineGuardianDto {
  @ApiProperty({ example: 'أحمد محمود' })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  fullName: string;

  @ApiPropertyOptional({ type: [InlineGuardianPhoneDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => InlineGuardianPhoneDto)
  phones?: InlineGuardianPhoneDto[];
}

export class CreateStudentDto {
  @ApiProperty({ example: 'يوسف أحمد' })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  fullName: string;

  @ApiProperty()
  @IsUUID()
  classGroupId: string;

  @ApiPropertyOptional({ description: 'معرّف ولي أمر موجود' })
  @IsOptional()
  @IsUUID()
  guardianId?: string;

  @ApiPropertyOptional({ type: InlineGuardianDto, description: 'إنشاء ولي أمر جديد مع الطالب' })
  @IsOptional()
  @ValidateNested()
  @Type(() => InlineGuardianDto)
  guardian?: InlineGuardianDto;
}
