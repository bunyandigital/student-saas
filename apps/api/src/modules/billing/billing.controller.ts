import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequestAuth } from '../../common/types/auth.types';
import { BillingService } from './billing.service';

@ApiTags('billing')
@ApiBearerAuth()
@Controller('billing')
export class BillingController {
  constructor(private readonly billing: BillingService) {}

  @Get('overview')
  overview(@CurrentUser() auth: RequestAuth) {
    return this.billing.overview(auth.tenantId);
  }

  @Get('records')
  records(@CurrentUser() auth: RequestAuth) {
    return this.billing.listRecords(auth.tenantId);
  }
}
