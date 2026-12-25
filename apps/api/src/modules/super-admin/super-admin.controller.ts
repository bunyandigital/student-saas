import { Body, Controller, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentAdmin } from '../../common/decorators/current-user.decorator';
import { SuperAdminOnly } from '../../common/decorators/super-admin.decorator';
import { RequestAdmin } from '../../common/types/auth.types';
import { SetTenantStatusDto } from './dto/tenant-status.dto';
import { SuperAdminService } from './super-admin.service';

@ApiTags('super-admin')
@ApiBearerAuth()
@SuperAdminOnly()
@Controller('super-admin')
export class SuperAdminController {
  constructor(private readonly service: SuperAdminService) {}

  @Get('tenants')
  tenants() {
    return this.service.listTenants();
  }

  @Get('stats')
  stats() {
    return this.service.stats();
  }

  @Post('billing/run')
  runBilling() {
    return this.service.runBilling();
  }

  @Post('billing/:id/confirm')
  confirm(@CurrentAdmin() admin: RequestAdmin, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.service.confirmBilling(admin.adminId, id);
  }

  @Post('tenants/:id/status')
  setStatus(@Param('id', new ParseUUIDPipe()) id: string, @Body() dto: SetTenantStatusDto) {
    return this.service.setTenantStatus(id, dto);
  }
}
