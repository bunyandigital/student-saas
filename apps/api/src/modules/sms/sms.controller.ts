import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { SmsMessageType, SmsRequestStatus } from '@prisma/client';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequestAuth } from '../../common/types/auth.types';
import { SubscriptionGuard } from '../tenants/guards/subscription.guard';
import { CreateManualSmsDto, SendFromSessionDto, UpdateSmsModeDto } from './dto/sms.dto';
import { SmsService } from './sms.service';

@ApiTags('sms')
@ApiBearerAuth()
@Controller('sms')
export class SmsController {
  constructor(private readonly sms: SmsService) {}

  @Get('settings')
  settings(@CurrentUser() auth: RequestAuth) {
    return this.sms.getTypeSettings(auth.tenantId);
  }

  @Patch('settings')
  updateSetting(@CurrentUser() auth: RequestAuth, @Body() dto: UpdateSmsModeDto) {
    return this.sms.updateTypeSetting(auth.tenantId, auth.userId, dto.messageType, dto.mode);
  }

  @Get('stats')
  stats(@CurrentUser() auth: RequestAuth) {
    return this.sms.stats(auth.tenantId);
  }

  @Get('requests')
  list(
    @CurrentUser() auth: RequestAuth,
    @Query('status') status?: SmsRequestStatus,
    @Query('messageType') messageType?: SmsMessageType,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.sms.list(auth.tenantId, { status, messageType, page, limit });
  }

  @UseGuards(SubscriptionGuard)
  @Post('requests')
  create(@CurrentUser() auth: RequestAuth, @Body() dto: CreateManualSmsDto) {
    return this.sms.createManual(auth.tenantId, auth.userId, dto);
  }

  @UseGuards(SubscriptionGuard)
  @Post('from-session')
  fromSession(@CurrentUser() auth: RequestAuth, @Body() dto: SendFromSessionDto) {
    return this.sms.sendFromSession(auth.tenantId, auth.userId, dto.sessionId, dto.messageTypes);
  }

  @Post('requests/:id/retry')
  retry(@CurrentUser() auth: RequestAuth, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.sms.retry(auth.tenantId, auth.userId, id);
  }

  @Post('requests/:id/cancel')
  cancel(@CurrentUser() auth: RequestAuth, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.sms.cancel(auth.tenantId, auth.userId, id);
  }

  @Post('worker/run')
  runWorker() {
    return this.sms.processPending(50);
  }
}
