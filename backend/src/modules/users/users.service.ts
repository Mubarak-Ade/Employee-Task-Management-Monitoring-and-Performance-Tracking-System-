import { db } from "../../db/index.js";
import { AppError } from "../../shared/errors/app-error.js";
import type { PaginationMeta } from "../../shared/http/api-response.js";
import { isUniqueViolation } from "../../shared/utils/postgres-errors.js";
import * as accountLifecycle from "../auth/account-lifecycle.service.js";
import { PERMISSIONS, roleHasPermission } from "../auth/auth.permissions.js";
import { canManageEmployee, canViewEmployee } from "../auth/auth.policies.js";
import { hashPassword } from "../auth/auth.password.js";
import * as authRepository from "../auth/auth.repository.js";
import type { AuthenticatedUser } from "../auth/auth.types.js";
import * as departmentsRepository from "../departments/departments.repository.js";
import type {
  CreateUserBody,
  ListUsersQuery,
  UpdateUserBody,
} from "./users.schemas.js";
import * as usersRepository from "./users.repository.js";
import type { PublicUser, UserViewScope } from "./users.repository.js";

export interface PaginatedUsers {
  users: PublicUser[];
  pagination: PaginationMeta;
}

export interface CreatedUser extends PublicUser {
  activationUrl?: string;
}

function forbidden(message = "You do not have permission to perform this action"): AppError {
  return new AppError(403, "FORBIDDEN", message);
}

function userNotFound(): AppError {
  return new AppError(404, "USER_NOT_FOUND", "Employee not found");
}

function emailInUse(): AppError {
  return new AppError(
    409,
    "EMAIL_IN_USE",
    "A user with this email already exists",
  );
}

function invalidDepartment(): AppError {
  return new AppError(
    400,
    "INVALID_DEPARTMENT",
    "Department does not exist or is inactive",
  );
}

async function assertEmailAvailable(
  email: string,
  excludeUserId?: string,
): Promise<void> {
  const existing = await usersRepository.findUserByEmailAny(email);
  if (existing && existing.id !== excludeUserId) {
    throw emailInUse();
  }
}

async function ensureValidDepartment(departmentId: string): Promise<void> {
  const department = await departmentsRepository.findDepartmentById(departmentId);
  if (!department || !department.isActive) {
    throw invalidDepartment();
  }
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

export async function listUsers(
  actor: AuthenticatedUser,
  query: ListUsersQuery,
): Promise<PaginatedUsers> {
  let scope: UserViewScope;

  if (roleHasPermission(actor.role, PERMISSIONS.EMPLOYEES_VIEW_ALL)) {
    scope = { type: "all" };
  } else if (
    roleHasPermission(actor.role, PERMISSIONS.EMPLOYEES_VIEW_DEPARTMENT)
  ) {
    scope = { type: "department", departmentId: actor.departmentId };
  } else if (roleHasPermission(actor.role, PERMISSIONS.EMPLOYEES_VIEW_SELF)) {
    scope = { type: "self", userId: actor.id };
  } else {
    throw forbidden();
  }

  const { users, total } = await usersRepository.listUsers({
    scope,
    departmentId: query.departmentId,
    role: query.role,
    isActive: query.isActive,
    search: query.search,
    page: query.page,
    limit: query.limit,
  });

  return {
    users,
    pagination: buildPagination(query.page, query.limit, total),
  };
}

export async function getUser(
  actor: AuthenticatedUser,
  userId: string,
): Promise<PublicUser> {
  const target = await usersRepository.findUserById(userId);
  if (!target) {
    throw userNotFound();
  }

  if (
    !canViewEmployee(actor, {
      id: target.id,
      departmentId: target.departmentId,
      role: target.role,
    })
  ) {
    throw forbidden("You do not have permission to view this employee");
  }

  return target;
}

export async function createUser(
  actor: AuthenticatedUser,
  input: CreateUserBody,
): Promise<CreatedUser> {
  const isSuperAdminActor = actor.role === "super_admin";

  if (
    !roleHasPermission(actor.role, PERMISSIONS.EMPLOYEES_MANAGE_ALL) &&
    !roleHasPermission(actor.role, PERMISSIONS.EMPLOYEES_MANAGE_DEPARTMENT)
  ) {
    throw forbidden();
  }

  const role = input.role;
  let departmentId = input.departmentId ?? null;

  if (!isSuperAdminActor) {
    if (role !== "staff") {
      throw forbidden("Supervisors can only create staff accounts");
    }
    if (!actor.departmentId) {
      throw forbidden("You must belong to a department to create employees");
    }
    if (departmentId !== null && departmentId !== actor.departmentId) {
      throw forbidden("You can only create employees in your department");
    }
    departmentId = actor.departmentId;
  }

  if (role === "super_admin") {
    if (departmentId !== null) {
      throw new AppError(
        400,
        "INVALID_DEPARTMENT_ASSIGNMENT",
        "super_admin must not belong to a department",
      );
    }
  } else {
    if (!departmentId) {
      throw new AppError(
        400,
        "DEPARTMENT_REQUIRED",
        "departmentId is required for supervisor and staff",
      );
    }
    await ensureValidDepartment(departmentId);
  }

  await assertEmailAvailable(input.email);

  if (input.password === undefined) {
    const now = new Date();
    try {
      const { userId, activationUrl } = await db.transaction(async (tx) => {
        const created = await usersRepository.createUser(
          {
            firstName: input.firstName,
            lastName: input.lastName,
            email: input.email,
            passwordHash: null,
            role,
            departmentId,
            isActive: true,
          },
          tx,
        );
        const invitation = await accountLifecycle.issueInvitation(
          tx,
          created,
          actor.id,
          now,
        );
        return { userId: created.id, activationUrl: invitation.activationUrl };
      });

      const user = await usersRepository.findUserById(userId);
      if (!user) {
        throw userNotFound();
      }
      return { ...user, activationUrl };
    } catch (err) {
      if (isUniqueViolation(err)) {
        throw emailInUse();
      }
      throw err;
    }
  }

  const passwordHash = await hashPassword(input.password);

  try {
    return await usersRepository.createUser({
      firstName: input.firstName,
      lastName: input.lastName,
      email: input.email,
      passwordHash,
      role,
      departmentId,
      isActive: input.isActive ?? true,
    });
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw emailInUse();
    }
    throw err;
  }
}

async function findManageableTarget(
  actor: AuthenticatedUser,
  userId: string,
): Promise<PublicUser> {
  const target = await usersRepository.findUserById(userId);
  if (!target) {
    throw userNotFound();
  }

  if (
    !canManageEmployee(actor, {
      id: target.id,
      departmentId: target.departmentId,
      role: target.role,
    })
  ) {
    throw forbidden("You do not have permission to manage this employee");
  }

  return target;
}

export async function resendInvitation(
  actor: AuthenticatedUser,
  userId: string,
): Promise<accountLifecycle.InvitationLink> {
  const target = await findManageableTarget(actor, userId);

  if (target.hasPassword) {
    throw new AppError(
      409,
      "ACCOUNT_ALREADY_ACTIVATED",
      "This employee has already activated their account",
    );
  }

  return db.transaction((tx) =>
    accountLifecycle.issueInvitation(tx, target, actor.id),
  );
}

export async function revokeInvitation(
  actor: AuthenticatedUser,
  userId: string,
): Promise<void> {
  const target = await findManageableTarget(actor, userId);
  await accountLifecycle.revokeInvitation(target.id);
}

export async function sendPasswordReset(
  actor: AuthenticatedUser,
  userId: string,
): Promise<accountLifecycle.PasswordResetLink> {
  const target = await findManageableTarget(actor, userId);

  if (!target.hasPassword) {
    throw new AppError(
      409,
      "ACCOUNT_NOT_ACTIVATED",
      "This employee has not activated their account yet",
    );
  }

  return db.transaction((tx) =>
    accountLifecycle.issuePasswordReset(tx, target, actor.id),
  );
}

export async function updateUser(
  actor: AuthenticatedUser,
  userId: string,
  input: UpdateUserBody,
): Promise<PublicUser> {
  const target = await usersRepository.findUserById(userId);
  if (!target) {
    throw userNotFound();
  }

  if (
    !canManageEmployee(actor, {
      id: target.id,
      departmentId: target.departmentId,
      role: target.role,
    })
  ) {
    throw forbidden("You do not have permission to manage this employee");
  }

  const isSuperAdminActor = actor.role === "super_admin";

  if (!isSuperAdminActor) {
    if (input.role !== undefined && input.role !== target.role) {
      throw forbidden("Only super_admin can change employee roles");
    }
    if (
      input.departmentId !== undefined &&
      input.departmentId !== target.departmentId
    ) {
      throw forbidden("Supervisors cannot move employees between departments");
    }
  }

  const nextRole = input.role ?? target.role;
  const nextDepartmentId =
    input.departmentId !== undefined ? input.departmentId : target.departmentId;

  if (nextRole === "super_admin") {
    if (nextDepartmentId !== null) {
      throw new AppError(
        400,
        "INVALID_DEPARTMENT_ASSIGNMENT",
        "super_admin must not belong to a department",
      );
    }
  } else {
    if (!nextDepartmentId) {
      throw new AppError(
        400,
        "DEPARTMENT_REQUIRED",
        "departmentId is required for supervisor and staff",
      );
    }
    if (nextDepartmentId !== target.departmentId) {
      await ensureValidDepartment(nextDepartmentId);
    }
  }

  const managedDepartment = await departmentsRepository.findDepartmentByManagerId(
    target.id,
  );
  if (managedDepartment) {
    if (nextRole !== "supervisor") {
      throw new AppError(
        409,
        "EMPLOYEE_IS_DEPARTMENT_MANAGER",
        "Reassign the department manager before changing this employee's role",
      );
    }
    if (nextDepartmentId !== target.departmentId) {
      throw new AppError(
        409,
        "EMPLOYEE_IS_DEPARTMENT_MANAGER",
        "Reassign the department manager before moving this employee",
      );
    }
    if (input.isActive === false) {
      throw new AppError(
        409,
        "EMPLOYEE_IS_DEPARTMENT_MANAGER",
        "Reassign the department manager before deactivating this employee",
      );
    }
  }

  if (input.email !== undefined && input.email !== target.email) {
    await assertEmailAvailable(input.email, target.id);
  }

  const changes: usersRepository.UpdateUserRecord = {};
  if (input.firstName !== undefined) changes.firstName = input.firstName;
  if (input.lastName !== undefined) changes.lastName = input.lastName;
  if (input.email !== undefined) changes.email = input.email;
  if (input.role !== undefined) changes.role = nextRole;
  if (input.departmentId !== undefined) {
    changes.departmentId = nextDepartmentId;
  }
  if (input.isActive !== undefined) changes.isActive = input.isActive;

  let shouldRevokeSessions = false;
  if (input.password !== undefined) {
    changes.passwordHash = await hashPassword(input.password);
    shouldRevokeSessions = true;
  }
  if (input.isActive === false && target.isActive) {
    shouldRevokeSessions = true;
  }

  let updated: PublicUser | undefined;
  try {
    updated = await usersRepository.updateUser(target.id, changes);
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw emailInUse();
    }
    throw err;
  }

  if (!updated) {
    throw userNotFound();
  }

  const shouldRevokeTokens =
    input.password !== undefined ||
    (input.isActive === false && target.isActive);

  if (shouldRevokeTokens) {
    await accountLifecycle.revokePendingTokensForUser(target.id);
  }

  if (shouldRevokeSessions) {
    await authRepository.revokeSessionsForUser(target.id);
  }

  if (shouldRevokeTokens) {
    const refreshed = await usersRepository.findUserById(target.id);
    if (!refreshed) {
      throw userNotFound();
    }
    return refreshed;
  }

  return updated;
}
