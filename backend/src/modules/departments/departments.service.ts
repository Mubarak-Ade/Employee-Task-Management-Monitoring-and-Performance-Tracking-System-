import { AppError } from "../../shared/errors/app-error.js";
import type { PaginationMeta } from "../../shared/http/api-response.js";
import {
  getUniqueViolationConstraint,
  isUniqueViolation,
} from "../../shared/utils/postgres-errors.js";
import { PERMISSIONS, roleHasPermission } from "../auth/auth.permissions.js";
import type { AuthenticatedUser } from "../auth/auth.types.js";
import * as usersRepository from "../users/users.repository.js";
import type {
  CreateDepartmentBody,
  ListDepartmentsQuery,
  UpdateDepartmentBody,
} from "./departments.schemas.js";
import * as departmentsRepository from "./departments.repository.js";
import type {
  DepartmentViewScope,
  PublicDepartment,
  UpdateDepartmentRecord,
} from "./departments.repository.js";

export interface PaginatedDepartments {
  departments: PublicDepartment[];
  pagination: PaginationMeta;
}

function forbidden(): AppError {
  return new AppError(
    403,
    "FORBIDDEN",
    "You do not have permission to perform this action",
  );
}

function departmentNotFound(): AppError {
  return new AppError(404, "DEPARTMENT_NOT_FOUND", "Department not found");
}

function departmentConflict(): AppError {
  return new AppError(
    409,
    "DEPARTMENT_CONFLICT",
    "Department name or code already exists",
  );
}

function invalidManager(): AppError {
  return new AppError(
    400,
    "INVALID_MANAGER",
    "Department manager must be an active supervisor belonging to this department",
  );
}

function managerAlreadyAssigned(): AppError {
  return new AppError(
    409,
    "MANAGER_ALREADY_ASSIGNED",
    "This supervisor already manages another department",
  );
}

function buildPagination(
  page: number,
  limit: number,
  total: number,
): PaginationMeta {
  return {
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
  };
}

export async function listDepartments(
  actor: AuthenticatedUser,
  query: ListDepartmentsQuery,
): Promise<PaginatedDepartments> {
  let scope: DepartmentViewScope;

  if (roleHasPermission(actor.role, PERMISSIONS.DEPARTMENTS_VIEW_ALL)) {
    scope = { type: "all" };
  } else if (
    roleHasPermission(actor.role, PERMISSIONS.DEPARTMENTS_VIEW_DEPARTMENT)
  ) {
    scope = { type: "department", departmentId: actor.departmentId };
  } else {
    throw forbidden();
  }

  const { departments, total } = await departmentsRepository.listDepartments({
    scope,
    isActive: query.isActive,
    search: query.search,
    page: query.page,
    limit: query.limit,
  });

  return {
    departments,
    pagination: buildPagination(query.page, query.limit, total),
  };
}

export async function createDepartment(
  actor: AuthenticatedUser,
  input: CreateDepartmentBody,
): Promise<PublicDepartment> {
  if (!roleHasPermission(actor.role, PERMISSIONS.DEPARTMENTS_MANAGE)) {
    throw forbidden();
  }

  if (input.managerId !== undefined && input.managerId !== null) {
    throw invalidManager();
  }

  const nameConflict = await departmentsRepository.findDepartmentByName(
    input.name,
  );
  if (nameConflict) {
    throw departmentConflict();
  }

  const codeConflict = await departmentsRepository.findDepartmentByCode(
    input.code,
  );
  if (codeConflict) {
    throw departmentConflict();
  }

  try {
    return await departmentsRepository.createDepartment({
      name: input.name,
      code: input.code,
      description: input.description ?? null,
      managerId: null,
      isActive: input.isActive ?? true,
    });
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw departmentConflict();
    }
    throw err;
  }
}

export async function updateDepartment(
  actor: AuthenticatedUser,
  departmentId: string,
  input: UpdateDepartmentBody,
): Promise<PublicDepartment> {
  if (!roleHasPermission(actor.role, PERMISSIONS.DEPARTMENTS_MANAGE)) {
    throw forbidden();
  }

  const existing = await departmentsRepository.findDepartmentById(departmentId);
  if (!existing) {
    throw departmentNotFound();
  }

  if (input.name !== undefined) {
    const conflict = await departmentsRepository.findDepartmentByName(
      input.name,
    );
    if (conflict && conflict.id !== existing.id) {
      throw departmentConflict();
    }
  }

  if (input.code !== undefined) {
    const conflict = await departmentsRepository.findDepartmentByCode(
      input.code,
    );
    if (conflict && conflict.id !== existing.id) {
      throw departmentConflict();
    }
  }

  let nextManagerId: string | null | undefined;
  if (input.managerId !== undefined) {
    if (input.managerId === null) {
      nextManagerId = null;
    } else {
      const manager = await usersRepository.findUserById(input.managerId);
      if (
        !manager ||
        !manager.isActive ||
        manager.role !== "supervisor" ||
        manager.departmentId !== existing.id
      ) {
        throw invalidManager();
      }

      const managedDepartment =
        await departmentsRepository.findDepartmentByManagerId(manager.id);
      if (managedDepartment && managedDepartment.id !== existing.id) {
        throw managerAlreadyAssigned();
      }

      nextManagerId = manager.id;
    }
  }

  const changes: UpdateDepartmentRecord = {};
  if (input.name !== undefined) changes.name = input.name;
  if (input.code !== undefined) changes.code = input.code;
  if (input.description !== undefined) {
    changes.description = input.description;
  }
  if (input.isActive !== undefined) changes.isActive = input.isActive;
  if (nextManagerId !== undefined) changes.managerId = nextManagerId;

  try {
    const updated = await departmentsRepository.updateDepartment(
      existing.id,
      changes,
    );
    if (!updated) {
      throw departmentNotFound();
    }
    return updated;
  } catch (err) {
    if (isUniqueViolation(err)) {
      const constraint = getUniqueViolationConstraint(err);
      if (constraint?.includes("manager_id")) {
        throw managerAlreadyAssigned();
      }
      throw departmentConflict();
    }
    throw err;
  }
}
