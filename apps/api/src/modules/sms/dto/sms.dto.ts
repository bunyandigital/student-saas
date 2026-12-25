import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SmsMessageType, SmsSendMode } from '@prisma/client';
import { ArrayNotEmpty, IsArray, IsEnum, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class UpdateSmsModeDto {
  @ApiProperty({ enum: SmsMessageType })
  @IsEnum(SmsMessageType)
  messageType: SmsMessageType;

  @ApiProperty({ enum: SmsSendMode })
  @IsEnum(SmsSendMode)
  mode: SmsSendMode;
}

export class SendFromSessionDto {
  @ApiProperty()
  @IsUUID()
  sessionId: string;

  @ApiProperty({ enum: SmsMessageType, isArray: true, example: ['ABSENCE', 'LATE'] })
  @IsArray()
  @ArrayNotEmpty()
  @IsEnum(SmsMessageType, { each: true })
  messageTypes: SmsMessageType[];
}

export class CreateManualSmsDto {
  @ApiProperty({ enum: SmsMessageType })
  @IsEnum(SmsMessageType)
  messageType: SmsMessageType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  studentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  classGroupId?: string;

  @ApiPropertyOptional({ description: 'نص الرسالة للإعلان العام' })
  @IsOptional()
  @IsString()
  @MaxLength(480)
  body?: string;
}
