import { ApiError, apiList, apiRequest, type QueryParams } from "@/lib/api/client";
import type { DepartmentRecord, PaginatedResult } from "@/lib/api/types";

export interface ListDepartmentsParams {
  page?: number;
  limit?: number;
  isActive?: boolean;
  search?: string;
}

export interface CreateDepartmentBody {
  name: string;
  code: string;
  description?: string | null;
  managerId?: string | null;
  isActive?: boolean;
}

export interface UpdateDepartmentBody {
  name?: string;
  code?: string;
  description?: string | null;
  managerId?: string | null;
  isActive?: boolean;
}

export function listDepartments(
  params: ListDepartmentsParams = {},
): Promise<PaginatedResult<DepartmentRecord>> {
  return apiList<DepartmentRecord>("/departments", params as QueryParams);
}

export function createDepartment(
  body: CreateDepartmentBody,
): Promise<DepartmentRecord> {
  return apiRequest<DepartmentRecord>("/departments", { method: "POST", body });
}

export function updateDepartment(
  id: string,
  body: UpdateDepartmentBody,
): Promise<DepartmentRecord> {
  return apiRequest<DepartmentRecord>(`/departments/${id}`, {
    method: "PATCH",
    body,
  });
}

/**
 * The backend does not expose GET /departments/:id. Resolve the record by
 * scanning the scoped paginated directory; replace this helper if a by-id
 * endpoint is introduced later.
 */
export async function fetchDepartmentById(id: string): Promise<DepartmentRecord> {
  let page = 1;
  let totalPages = 1;
  const limit = 100;
  do {
    const result = await listDepartments({ page, limit });
    const found = result.items.find((department) => department.id === id);
    if (found) return found;
    totalPages = Math.max(1, result.pagination.totalPages);
    page += 1;
  } while (page <= totalPages && page <= 50);
  throw new ApiError(404, "DEPARTMENT_NOT_FOUND", "Department not found");
}
