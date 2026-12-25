import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { AuthenticatedRequest } from '../../../common/types/auth.types';
import { ForbiddenSubscriptionError, TenantsService } from '../tenants.service';

/**
 * Blocks write endpoints for RESTRICTED / ARCHIVED tenants (PRD 5.3.c).
 */
@Injectable()
export class SubscriptionGuard implements CanActivate {
  constructor(private readonly tenants: TenantsService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const tenantId = request.auth?.tenantId;
    if (!tenantId) return true;
    const state = await this.tenants.getSubscriptionState(tenantId);
    if (!state.canWrite) throw new ForbiddenSubscriptionError(state.status);
    return true;
  }
}
