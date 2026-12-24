import { AppError } from "../../shared/errors/app-error.js";
import type { PaginationMeta } from "../../shared/http/api-response.js";
import { isUniqueViolation } from "../../shared/utils/postgres-errors.js";
import { PERMISSIONS, roleHasPermission } from "../auth/auth.permissions.js";
import {
  canEvaluateEmployee,
  canViewPerformance,
} from "../auth/auth.policies.js";
import type { AuthenticatedUser } from "../auth/auth.types.js";
import * as usersRepository from "../users/users.repository.js";
import * as evaluationsRepository from "./performance-evaluations.repository.js";
import type {
  EvaluationUpdateRecord,
  EvaluationView,
} from "./performance-evaluations.repository.js";
import type {
  CreateEvaluationBody,
  ListEvaluationsQuery,
  UpdateEvaluationBody,
} from "./performance-evaluations.schemas.js";

export interface PaginatedEvaluations {
  evaluations: EvaluationView[];
  pagination: PaginationMeta;
}

function forbidden(
  message = "You do not have permission to perform this action",
): AppError {
  return new AppError(403, "FORBIDDEN", message);
}

function evaluationNotFound(): AppError {
  return new AppError(
    404,
    "EVALUATION_NOT_FOUND",
    "Performance evaluation not found",
  );
}

function employeeNotFound(): AppError {
  return new AppError(404, "USER_NOT_FOUND", "Employee not found");
}

function employeeInactive(): AppError {
  return new AppError(409, "EMPLOYEE_INACTIVE", "Employee is inactive");
}

function evaluationExists(): AppError {
  return new AppError(
    409,
    "EVALUATION_EXISTS",
    "An evaluation for this employee and period already exists",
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

function hasEvaluatePermission(actor: AuthenticatedUser): boolean {
  return (
    roleHasPermission(actor.role, PERMISSIONS.PERFORMANCE_EVALUATE_TEAM) ||
    roleHasPermission(actor.role, PERMISSIONS.PERFORMANCE_EVALUATE_ALL)
  );
}

function normalizeComments(comments: string | null | undefined): string | null {
  if (comments === undefined || comments === null) {
    return null;
  }
  const trimmed = comments.trim();
  return trimmed.length === 0 ? null : trimmed;
}

async function getEvaluationViewById(id: string): Promise<EvaluationView> {
  const found = await evaluationsRepository.findEvaluationById(id);
  if (!found) {
    throw evaluationNotFound();
  }
  return found.evaluation;
}

export async function listEvaluations(
  actor: AuthenticatedUser,
  query: ListEvaluationsQuery,
): Promise<PaginatedEvaluations> {
  const target = await usersRepository.findUserById(query.employeeId);
  if (!target) {
    throw employeeNotFound();
  }

  if (
    !canViewPerformance(actor, {
      id: target.id,
      departmentId: target.departmentId,
    })
  ) {
    throw forbidden("You do not have permission to view this employee");
  }

  const { evaluations, total } =
    await evaluationsRepository.listEvaluationsForEmployee({
      employeeId: target.id,
      page: query.page,
      limit: query.limit,
    });

  return {
    evaluations,
    pagination: buildPagination(query.page, query.limit, total),
  };
}

export async function getEvaluation(
  actor: AuthenticatedUser,
  evaluationId: string,
): Promise<EvaluationView> {
  const found = await evaluationsRepository.findEvaluationById(evaluationId);
  if (!found) {
    throw evaluationNotFound();
  }

  if (
    !canViewPerformance(actor, {
      id: found.evaluation.employeeId,
      departmentId: found.employeeDepartmentId,
    })
  ) {
    throw forbidden("You do not have permission to view this evaluation");
  }

  return found.evaluation;
}

export async function createEvaluation(
  actor: AuthenticatedUser,
  input: CreateEvaluationBody,
): Promise<EvaluationView> {
  const target = await usersRepository.findUserById(input.employeeId);
  if (!target) {
    throw employeeNotFound();
  }

  if (!target.isActive) {
    throw employeeInactive();
  }

  if (actor.id === target.id) {
    throw forbidden("You cannot evaluate yourself");
  }

  if (
    !canEvaluateEmployee(actor, {
      id: target.id,
      departmentId: target.departmentId,
      role: target.role,
      isActive: target.isActive,
    })
  ) {
    throw forbidden("You do not have permission to evaluate this employee");
  }

  const ownerIntervention = roleHasPermission(
    actor.role,
    PERMISSIONS.PERFORMANCE_EVALUATE_ALL,
  );

  let createdId: string;
  try {
    const created = await evaluationsRepository.createEvaluation({
      employeeId: target.id,
      evaluatorId: actor.id,
      periodStart: input.periodStart,
      periodEnd: input.periodEnd,
      workQuality: input.workQuality,
      reliability: input.reliability,
      communication: input.communication,
      initiative: input.initiative,
      comments: normalizeComments(input.comments),
      ownerIntervention,
    });
    createdId = created.id;
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw evaluationExists();
    }
    throw err;
  }

  return getEvaluationViewById(createdId);
}

export async function updateEvaluation(
  actor: AuthenticatedUser,
  evaluationId: string,
  input: UpdateEvaluationBody,
): Promise<EvaluationView> {
  if (!hasEvaluatePermission(actor)) {
    throw forbidden();
  }

  const existing =
    await evaluationsRepository.findEvaluationRecordById(evaluationId);
  if (!existing) {
    throw evaluationNotFound();
  }

  if (existing.evaluatorId !== actor.id) {
    throw forbidden("Only the evaluator can modify this evaluation");
  }

  const changes: EvaluationUpdateRecord = {};
  if (input.periodStart !== undefined) changes.periodStart = input.periodStart;
  if (input.periodEnd !== undefined) changes.periodEnd = input.periodEnd;
  if (input.workQuality !== undefined) changes.workQuality = input.workQuality;
  if (input.reliability !== undefined) changes.reliability = input.reliability;
  if (input.communication !== undefined) {
    changes.communication = input.communication;
  }
  if (input.initiative !== undefined) changes.initiative = input.initiative;
  if (input.comments !== undefined) {
    changes.comments = normalizeComments(input.comments);
  }

  try {
    const updated = await evaluationsRepository.updateEvaluation(
      existing.id,
      changes,
    );
    if (!updated) {
      throw evaluationNotFound();
    }
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw evaluationExists();
    }
    throw err;
  }

  return getEvaluationViewById(existing.id);
}

export async function deleteEvaluation(
  actor: AuthenticatedUser,
  evaluationId: string,
): Promise<void> {
  if (!hasEvaluatePermission(actor)) {
    throw forbidden();
  }

  const existing =
    await evaluationsRepository.findEvaluationRecordById(evaluationId);
  if (!existing) {
    throw evaluationNotFound();
  }

  if (existing.evaluatorId !== actor.id) {
    throw forbidden("Only the evaluator can delete this evaluation");
  }

  await evaluationsRepository.deleteEvaluation(existing.id);
}
