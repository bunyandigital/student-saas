import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBooleanString, IsOptional, IsString, IsUUID } from 'class-validator';

export class ListStudentsDto {
  @ApiPropertyOptional({ description: 'بحث بالاسم' })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  classGroupId?: string;

  @ApiPropertyOptional({ description: 'true لإظهار المؤرشف فقط' })
  @IsOptional()
  @IsBooleanString()
  includeArchived?: string;

  @ApiPropertyOptional({ default: '1' })
  @IsOptional()
  page?: string;

  @ApiPropertyOptional({ default: '20' })
  @IsOptional()
  limit?: string;
}
