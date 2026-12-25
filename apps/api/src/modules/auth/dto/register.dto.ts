import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class RegisterDto {
  @ApiProperty({ example: 'سنتر النور' })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  tenantName: string;

  @ApiProperty({ example: 'teacher@example.com' })
  @IsEmail()
  email: string;

  @ApiProperty({ example: 'StrongPass123', minLength: 8 })
  @IsString()
  @MinLength(8)
  @MaxLength(72)
  password: string;

  @ApiProperty({ required: false, example: 'أ. محمد' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  fullName?: string;
}
