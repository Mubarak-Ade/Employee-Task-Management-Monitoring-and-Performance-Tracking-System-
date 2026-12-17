import type { UserRole } from "../../db/schema/enums.js";
import type { Permission } from "./auth.permissions.js";

export interface AuthenticatedUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: UserRole;
  departmentId: string | null;
}

export interface AuthContext {
  sessionId: string;
}

export interface AuthResponse {
  user: AuthenticatedUser;
  permissions: Permission[];
  accessToken: string;
  tokenType: "Bearer";
  expiresIn: number;
}

export interface AuthResult {
  response: AuthResponse;
  refreshToken: string;
}

export interface RequestMeta {
  userAgent: string | null;
  ipAddress: string | null;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
      auth?: AuthContext;
    }
  }
}
