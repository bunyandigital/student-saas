import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequestAuth } from '../../common/types/auth.types';
import { ReportsService } from './reports.service';

@ApiTags('reports')
@ApiBearerAuth()
@Controller('reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('dashboard')
  dashboard(@CurrentUser() auth: RequestAuth) {
    return this.reports.dashboard(auth.tenantId);
  }

  @Get('attendance')
  attendance(
    @CurrentUser() auth: RequestAuth,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('classGroupId') classGroupId?: string,
  ) {
    return this.reports.attendanceReport(auth.tenantId, { from, to, classGroupId });
  }

  @Get('payments')
  payments(@CurrentUser() auth: RequestAuth, @Query('from') from?: string, @Query('to') to?: string) {
    return this.reports.paymentsReport(auth.tenantId, { from, to });
  }

  @Get('students/:id/timeline')
  timeline(@CurrentUser() auth: RequestAuth, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.reports.studentTimeline(auth.tenantId, id);
  }
}
