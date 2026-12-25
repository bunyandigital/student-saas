import { Body, Controller, Get, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequestAuth } from '../../common/types/auth.types';
import { UpdateTenantSettingsDto } from './dto/update-tenant-settings.dto';
import { TenantsService } from './tenants.service';

@ApiTags('tenants')
@ApiBearerAuth()
@Controller('tenants')
export class TenantsController {
  constructor(private readonly tenants: TenantsService) {}

  @Get('settings')
  getSettings(@CurrentUser() auth: RequestAuth) {
    return this.tenants.getSettings(auth.tenantId);
  }

  @Patch('settings')
  updateSettings(@CurrentUser() auth: RequestAuth, @Body() dto: UpdateTenantSettingsDto) {
    return this.tenants.updateSettings(auth.tenantId, auth.userId, dto);
  }

  @Get('subscription')
  subscription(@CurrentUser() auth: RequestAuth) {
    return this.tenants.getSubscriptionState(auth.tenantId);
  }
}
