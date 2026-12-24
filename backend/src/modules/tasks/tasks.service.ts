import { AppError } from "../../shared/errors/app-error.js";
import type { PaginationMeta } from "../../shared/http/api-response.js";
import { PERMISSIONS, roleHasPermission } from "../auth/auth.permissions.js";
import { canCancelTask, canViewTask } from "../auth/auth.policies.js";
import type { AuthenticatedUser } from "../auth/auth.types.js";
import * as usersRepository from "../users/users.repository.js";
import { resolveAssignmentTypeForMode } from "../task-assignments/task-assignment-rules.js";
import {
  duplicateAssignee,
  forbidden,
  invalidAssignee,
  taskNotActive,
  taskNotFound,
} from "./task-errors.js";
import {
  listTaskHistory,
  type TaskHistoryEntry,
  type TaskHistoryView,
} from "./task-history.repository.js";
import type {
  CancelTaskBody,
  CreateTaskBody,
  ListTasksQuery,
  UpdateTaskBody,
} from "./tasks.schemas.js";
import * as tasksRepository from "./tasks.repository.js";
import type {
  CreateTaskAssignmentRecord,
  TaskAssignmentView,
  TaskViewScope,
  TaskWithAssignments,
  UpdateTaskRecord,
} from "./tasks.repository.js";

export interface PaginatedTasks {
  tasks: TaskWithAssignments[];
  pagination: PaginationMeta;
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

function groupAssignmentsByTask(
  assignments: TaskAssignmentView[],
): Map<string, TaskAssignmentView[]> {
  const grouped = new Map<string, TaskAssignmentView[]>();

  for (const assignment of assignments) {
    const existing = grouped.get(assignment.taskId);
    if (existing) {
      existing.push(assignment);
    } else {
      grouped.set(assignment.taskId, [assignment]);
    }
  }

  return grouped;
}

async function attachAssignments(
  tasks: tasksRepository.TaskRow[],
): Promise<TaskWithAssignments[]> {
  const assignments = await tasksRepository.findAssignmentsByTaskIds(
    tasks.map((task) => task.id),
  );
  const grouped = groupAssignmentsByTask(assignments);

  return tasks.map((task) => ({
    ...task,
    assignments: grouped.get(task.id) ?? [],
  }));
}

async function getTaskWithAssignments(
  taskId: string,
): Promise<TaskWithAssignments | undefined> {
  const task = await tasksRepository.findTaskById(taskId);
  if (!task) {
    return undefined;
  }

  const assignments = await tasksRepository.findAssignmentsByTaskId(task.id);
  return { ...task, assignments };
}

export async function listTasks(
  actor: AuthenticatedUser,
  query: ListTasksQuery,
): Promise<PaginatedTasks> {
  let scope: TaskViewScope;

  if (roleHasPermission(actor.role, PERMISSIONS.TASKS_VIEW_ALL)) {
    scope = { type: "all" };
  } else if (roleHasPermission(actor.role, PERMISSIONS.TASKS_VIEW_MANAGED)) {
    scope = { type: "managed", userId: actor.id };
  } else if (roleHasPermission(actor.role, PERMISSIONS.TASKS_VIEW_ASSIGNED)) {
    scope = { type: "assigned", userId: actor.id };
  } else {
    throw forbidden();
  }

  const { tasks, total } = await tasksRepository.listTasks({
    scope,
    status: query.status,
    priority: query.priority,
    search: query.search,
    page: query.page,
    limit: query.limit,
  });

  return {
    tasks: await attachAssignments(tasks),
    pagination: buildPagination(query.page, query.limit, total),
  };
}

export async function getTask(
  actor: AuthenticatedUser,
  taskId: string,
): Promise<TaskWithAssignments> {
  const task = await getTaskWithAssignments(taskId);
  if (!task) {
    throw taskNotFound();
  }

  if (
    !canViewTask(actor, {
      createdBy: task.createdBy,
      assigneeIds: task.assignments.map((assignment) => assignment.employeeId),
    })
  ) {
    throw forbidden("You do not have permission to view this task");
  }

  return task;
}

export async function getTaskHistory(
  actor: AuthenticatedUser,
  taskId: string,
): Promise<TaskHistoryView[]> {
  const task = await getTaskWithAssignments(taskId);
  if (!task) {
    throw taskNotFound();
  }

  if (
    !canViewTask(actor, {
      createdBy: task.createdBy,
      assigneeIds: task.assignments.map((assignment) => assignment.employeeId),
    })
  ) {
    throw forbidden("You do not have permission to view this task history");
  }

  return listTaskHistory(task.id);
}

export async function createTask(
  actor: AuthenticatedUser,
  input: CreateTaskBody,
): Promise<TaskWithAssignments> {
  if (
    !roleHasPermission(actor.role, PERMISSIONS.TASKS_CREATE) ||
    !roleHasPermission(actor.role, PERMISSIONS.TASKS_ASSIGN)
  ) {
    throw forbidden();
  }

  const employeeIds = input.assignments.map(
    (assignment) => assignment.employeeId,
  );

  if (new Set(employeeIds).size !== employeeIds.length) {
    throw duplicateAssignee();
  }

  const employees = await usersRepository.findUsersByIds(employeeIds);
  const employeeById = new Map(
    employees.map((employee) => [employee.id, employee]),
  );

  if (employees.length !== employeeIds.length) {
    throw invalidAssignee("One or more assigned employees do not exist");
  }

  const canAssignAcrossDepartments = roleHasPermission(
    actor.role,
    PERMISSIONS.TASKS_ASSIGN_CROSS_DEPARTMENT,
  );

  const assignments: CreateTaskAssignmentRecord[] = input.assignments.map(
    (assignment) => {
      const employee = employeeById.get(assignment.employeeId);

      if (!employee || !employee.isActive || employee.role !== "staff") {
        throw invalidAssignee(
          "Assignments must reference active staff employees",
        );
      }

      if (
        employee.departmentId !== actor.departmentId &&
        !canAssignAcrossDepartments
      ) {
        throw forbidden("You cannot assign tasks outside your department");
      }

      const assignmentType = resolveAssignmentTypeForMode(
        input.responsibilityMode,
        assignment.assignmentType,
      );

      return {
        employeeId: employee.id,
        assignedBy: actor.id,
        responsibilityTitle: assignment.responsibilityTitle ?? null,
        responsibilityDescription:
          assignment.responsibilityDescription ?? null,
        assignmentType,
      };
    },
  );

  const { task, assignments: createdAssignments } =
    await tasksRepository.createTaskWithAssignments({
      task: {
        title: input.title,
        description: input.description,
        createdBy: actor.id,
        priority: input.priority,
        responsibilityMode: input.responsibilityMode,
        originalDeadline: input.deadline,
        currentDeadline: input.deadline,
        clientReference: input.clientReference ?? null,
        shipmentReference: input.shipmentReference ?? null,
        containerNumber: input.containerNumber ?? null,
        warehouseReference: input.warehouseReference ?? null,
      },
      assignments,
    });

  return {
    ...task,
    assignments: createdAssignments.map((assignment) => {
      const employee = employeeById.get(assignment.employeeId);
      if (!employee) {
        throw new Error("Assigned employee disappeared during task creation");
      }
      return tasksRepository.toAssignmentView(assignment, employee);
    }),
  };
}

export async function updateTask(
  actor: AuthenticatedUser,
  taskId: string,
  input: UpdateTaskBody,
): Promise<TaskWithAssignments> {
  if (!roleHasPermission(actor.role, PERMISSIONS.TASKS_UPDATE_MANAGED)) {
    throw forbidden();
  }

  const task = await tasksRepository.findTaskById(taskId);
  if (!task) {
    throw taskNotFound();
  }

  if (task.createdBy !== actor.id) {
    throw forbidden("Only the assigning supervisor can update this task");
  }

  if (task.status !== "active") {
    throw taskNotActive();
  }

  if (input.deadline !== undefined) {
    if (input.reason === undefined) {
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        "A reason is required when changing the deadline",
      );
    }
    if (input.deadline.getTime() === task.currentDeadline.getTime()) {
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        "New deadline must differ from the current deadline",
      );
    }
  }

  const changes: UpdateTaskRecord = {};
  const previousTaskValues: Record<string, unknown> = {};
  const newTaskValues: Record<string, unknown> = {};

  if (input.title !== undefined && input.title !== task.title) {
    changes.title = input.title;
    previousTaskValues.title = task.title;
    newTaskValues.title = input.title;
  }
  if (input.description !== undefined && input.description !== task.description) {
    changes.description = input.description;
    previousTaskValues.description = task.description;
    newTaskValues.description = input.description;
  }
  if (input.priority !== undefined && input.priority !== task.priority) {
    changes.priority = input.priority;
    previousTaskValues.priority = task.priority;
    newTaskValues.priority = input.priority;
  }
  if (
    input.clientReference !== undefined &&
    input.clientReference !== task.clientReference
  ) {
    changes.clientReference = input.clientReference;
    previousTaskValues.clientReference = task.clientReference;
    newTaskValues.clientReference = input.clientReference;
  }
  if (
    input.shipmentReference !== undefined &&
    input.shipmentReference !== task.shipmentReference
  ) {
    changes.shipmentReference = input.shipmentReference;
    previousTaskValues.shipmentReference = task.shipmentReference;
    newTaskValues.shipmentReference = input.shipmentReference;
  }
  if (
    input.containerNumber !== undefined &&
    input.containerNumber !== task.containerNumber
  ) {
    changes.containerNumber = input.containerNumber;
    previousTaskValues.containerNumber = task.containerNumber;
    newTaskValues.containerNumber = input.containerNumber;
  }
  if (
    input.warehouseReference !== undefined &&
    input.warehouseReference !== task.warehouseReference
  ) {
    changes.warehouseReference = input.warehouseReference;
    previousTaskValues.warehouseReference = task.warehouseReference;
    newTaskValues.warehouseReference = input.warehouseReference;
  }

  if (input.deadline !== undefined) {
    changes.currentDeadline = input.deadline;
  }

  if (Object.keys(changes).length === 0) {
    const assignments = await tasksRepository.findAssignmentsByTaskId(task.id);
    return { ...task, assignments };
  }

  const reason = input.reason ?? null;
  const history: TaskHistoryEntry[] = [];

  if (Object.keys(newTaskValues).length > 0) {
    history.push({
      taskId: task.id,
      assignmentId: null,
      actorId: actor.id,
      action: "task_updated",
      previousValues: previousTaskValues,
      newValues: newTaskValues,
      reason,
    });
  }

  if (input.deadline !== undefined) {
    history.push({
      taskId: task.id,
      assignmentId: null,
      actorId: actor.id,
      action: "deadline_extended",
      previousValues: {
        currentDeadline: task.currentDeadline.toISOString(),
        originalDeadline: task.originalDeadline.toISOString(),
      },
      newValues: {
        currentDeadline: input.deadline.toISOString(),
        originalDeadline: task.originalDeadline.toISOString(),
      },
      reason,
    });
  }

  const updated = await tasksRepository.updateTask(task.id, {
    changes,
    history,
  });
  if (!updated) {
    throw taskNotActive();
  }

  const assignments = await tasksRepository.findAssignmentsByTaskId(updated.id);
  return { ...updated, assignments };
}

export async function cancelTask(
  actor: AuthenticatedUser,
  taskId: string,
  input: CancelTaskBody,
): Promise<TaskWithAssignments> {
  const task = await tasksRepository.findTaskById(taskId);
  if (!task) {
    throw taskNotFound();
  }

  if (!canCancelTask(actor, { createdBy: task.createdBy })) {
    throw forbidden("You do not have permission to cancel this task");
  }

  if (task.status !== "active") {
    throw taskNotActive();
  }

  const cancelled = await tasksRepository.cancelTask(
    task.id,
    actor.id,
    input.reason,
  );
  if (!cancelled) {
    throw taskNotActive();
  }

  const assignments = await tasksRepository.findAssignmentsByTaskId(cancelled.id);
  return { ...cancelled, assignments };
}
