import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequestAuth } from '../../common/types/auth.types';
import { SubscriptionGuard } from '../tenants/guards/subscription.guard';
import { AttendanceService } from './attendance.service';
import {
  FinalizeSessionDto,
  MarkAttendanceDto,
  OpenSessionDto,
  ReopenSessionDto,
} from './dto/attendance.dto';

@ApiTags('attendance')
@ApiBearerAuth()
@Controller('attendance')
export class AttendanceController {
  constructor(private readonly attendance: AttendanceService) {}

  @Get('today')
  today(@CurrentUser() auth: RequestAuth, @Query('date') date?: string) {
    return this.attendance.todayBoard(auth.tenantId, date);
  }

  @Get('sessions')
  list(
    @CurrentUser() auth: RequestAuth,
    @Query('date') date?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('classGroupId') classGroupId?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.attendance.listSessions(auth.tenantId, { date, from, to, classGroupId, page, limit });
  }

  @UseGuards(SubscriptionGuard)
  @Post('sessions')
  open(@CurrentUser() auth: RequestAuth, @Body() dto: OpenSessionDto) {
    return this.attendance.openSession(auth.tenantId, auth.userId, dto);
  }

  @Get('sessions/:id')
  findOne(@CurrentUser() auth: RequestAuth, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.attendance.getSession(auth.tenantId, id);
  }

  @UseGuards(SubscriptionGuard)
  @Post('sessions/:id/mark')
  mark(
    @CurrentUser() auth: RequestAuth,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: MarkAttendanceDto,
  ) {
    return this.attendance.mark(auth.tenantId, auth.userId, id, dto);
  }

  @UseGuards(SubscriptionGuard)
  @Post('sessions/:id/finalize')
  finalize(
    @CurrentUser() auth: RequestAuth,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: FinalizeSessionDto,
  ) {
    return this.attendance.finalize(auth.tenantId, auth.userId, id, dto);
  }

  @Post('sessions/:id/reopen')
  reopen(
    @CurrentUser() auth: RequestAuth,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: ReopenSessionDto,
  ) {
    return this.attendance.reopen(auth.tenantId, auth.userId, id, dto);
  }

  @Get('students/:id/stats')
  studentStats(@CurrentUser() auth: RequestAuth, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.attendance.studentStats(auth.tenantId, id);
  }
}
