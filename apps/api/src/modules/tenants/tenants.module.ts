import { Global, Module } from '@nestjs/common';
import { SubscriptionGuard } from './guards/subscription.guard';
import { TenantsController } from './tenants.controller';
import { TenantsService } from './tenants.service';

@Global()
@Module({
  controllers: [TenantsController],
  providers: [TenantsService, SubscriptionGuard],
  exports: [TenantsService, SubscriptionGuard],
})
export class TenantsModule {}
