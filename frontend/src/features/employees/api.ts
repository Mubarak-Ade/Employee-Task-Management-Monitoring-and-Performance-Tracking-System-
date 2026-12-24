import { apiRequest, apiList, type QueryParams } from "@/lib/api/client";
import type {
  CreatedEmployeeRecord,
  EmployeeInvitationLink,
  EmployeePasswordResetLink,
  PaginatedResult,
  UserRecord,
  UserRole,
} from "@/lib/api/types";

export interface ListEmployeesParams {
  page?: number;
  limit?: number;
  departmentId?: string;
  role?: UserRole;
  isActive?: boolean;
  search?: string;
}

export interface CreateEmployeeBody {
  firstName: string;
  lastName: string;
  email: string;
  password?: string;
  role: UserRole;
  departmentId?: string | null;
  isActive?: boolean;
}

export interface UpdateEmployeeBody {
  firstName?: string;
  lastName?: string;
  email?: string;
  password?: string;
  role?: UserRole;
  departmentId?: string | null;
  isActive?: boolean;
}

export function listEmployees(
  params: ListEmployeesParams = {},
): Promise<PaginatedResult<UserRecord>> {
  return apiList<UserRecord>("/users", params as QueryParams);
}

export function getEmployee(id: string): Promise<UserRecord> {
  return apiRequest<UserRecord>(`/users/${id}`);
}

export function createEmployee(
  body: CreateEmployeeBody,
): Promise<CreatedEmployeeRecord> {
  return apiRequest<CreatedEmployeeRecord>("/users", { method: "POST", body });
}

export function updateEmployee(
  id: string,
  body: UpdateEmployeeBody,
): Promise<UserRecord> {
  return apiRequest<UserRecord>(`/users/${id}`, { method: "PATCH", body });
}

export function resendEmployeeInvitation(
  id: string,
): Promise<EmployeeInvitationLink> {
  return apiRequest<EmployeeInvitationLink>(`/users/${id}/invitation`, {
    method: "POST",
  });
}

export function revokeEmployeeInvitation(id: string): Promise<void> {
  return apiRequest<void>(`/users/${id}/invitation`, { method: "DELETE" });
}

export function sendEmployeePasswordReset(
  id: string,
): Promise<EmployeePasswordResetLink> {
  return apiRequest<EmployeePasswordResetLink>(`/users/${id}/password-reset`, {
    method: "POST",
  });
}
