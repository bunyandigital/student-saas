import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequestAuth } from '../../common/types/auth.types';
import { SubscriptionGuard } from '../tenants/guards/subscription.guard';
import { MarkPaidDto } from './dto/mark-paid.dto';
import { PaymentsService } from './payments.service';

@ApiTags('payments')
@ApiBearerAuth()
@Controller('payments')
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Get('students')
  listStudents(
    @CurrentUser() auth: RequestAuth,
    @Query('status') status?: 'paid' | 'unpaid' | 'all',
    @Query('classGroupId') classGroupId?: string,
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.payments.listStudentsWithStatus(auth.tenantId, { status, classGroupId, search, page, limit });
  }

  @Get('summary')
  summary(@CurrentUser() auth: RequestAuth) {
    return this.payments.summary(auth.tenantId);
  }

  @Get('students/:id/history')
  history(@CurrentUser() auth: RequestAuth, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.payments.history(auth.tenantId, id);
  }

  @UseGuards(SubscriptionGuard)
  @Post()
  markPaid(@CurrentUser() auth: RequestAuth, @Body() dto: MarkPaidDto) {
    return this.payments.markPaid(auth.tenantId, auth.userId, dto);
  }
}
