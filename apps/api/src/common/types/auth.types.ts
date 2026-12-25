import { Request } from 'express';

export interface JwtUserPayload {
  sub: string;
  tid: string;
  typ: 'user';
  role: string;
}

export interface JwtSuperPayload {
  sub: string;
  typ: 'super';
}

export interface RequestAuth {
  userId: string;
  tenantId: string;
  role: string;
  email: string;
  fullName: string | null;
  tenantName: string;
  tenantStatus: string;
}

export interface RequestAdmin {
  adminId: string;
  email: string;
  fullName: string | null;
}

export interface AuthenticatedRequest extends Request {
  auth?: RequestAuth;
  admin?: RequestAdmin;
}
