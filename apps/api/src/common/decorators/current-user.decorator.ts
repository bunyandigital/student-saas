import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { AuthenticatedRequest, RequestAuth } from '../types/auth.types';

export const CurrentUser = createParamDecorator((_data: unknown, ctx: ExecutionContext): RequestAuth => {
  const request = ctx.switchToHttp().getRequest<AuthenticatedRequest>();
  return request.auth as RequestAuth;
});

export const CurrentAdmin = createParamDecorator((_data: unknown, ctx: ExecutionContext) => {
  const request = ctx.switchToHttp().getRequest<AuthenticatedRequest>();
  return request.admin;
});
