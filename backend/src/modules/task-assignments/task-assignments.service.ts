import { isUniqueViolation } from "../../shared/utils/postgres-errors.js";
import {
  PERMISSIONS,
  roleHasPermission,
} from "../auth/auth.permissions.js";
import {
  canCancelTask,
  canExecuteAssignment,
  canReassignTask,
} from "../auth/auth.policies.js";
import type { AuthenticatedUser } from "../auth/auth.types.js";
import * as usersRepository from "../users/users.repository.js";
import {
  isActiveAssignmentStatus,
  resolveAssignmentTypeForMode,
} from "./task-assignment-rules.js";
import {
  activeTimerExists,
  assignmentNotActive,
  assignmentNotFound,
  duplicateAssignee,
  forbidden,
  invalidAssignee,
  invalidAssignmentTransition,
  reportPendingReview,
  taskNotActive,
  taskNotFound,
} from "../tasks/task-errors.js";
import type { TaskHistoryEntry } from "../tasks/task-history.repository.js";
import * as taskAssignmentsRepository from "./task-assignments.repository.js";
import type { UpdateAssignmentRecord } from "./task-assignments.repository.js";
import * as taskExecutionRepository from "./task-execution.repository.js";
import type { AssignmentExecutionAction } from "./task-execution.repository.js";
import type {
  AddTaskAssignmentsBody,
  CancelAssignmentBody,
  ReassignAssignmentBody,
  UpdateAssignmentBody,
  UpdateAssignmentProgressBody,
} from "./task-assignments.schemas.js";
import * as tasksRepository from "../tasks/tasks.repository.js";
import type {
  CreateTaskAssignmentRecord,
  TaskAssignmentView,
} from "../tasks/tasks.repository.js";

async function getAssignmentViewOrThrow(
  assignmentId: string,
): Promise<TaskAssignmentView> {
  const view = await tasksRepository.findAssignmentViewById(assignmentId);
  if (!view) {
    throw assignmentNotFound();
  }
  return view;
}

export async function addTaskAssignments(
  actor: AuthenticatedUser,
  taskId: string,
  input: AddTaskAssignmentsBody,
): Promise<TaskAssignmentView[]> {
  if (!roleHasPermission(actor.role, PERMISSIONS.TASKS_ASSIGN)) {
    throw forbidden();
  }

  const task = await tasksRepository.findTaskById(taskId);
  if (!task) {
    throw taskNotFound();
  }

  if (task.createdBy !== actor.id) {
    throw forbidden(
      "Only the assigning supervisor can add assignments to this task",
    );
  }

  if (task.status !== "active") {
    throw taskNotActive();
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

  const existingAssignments = await tasksRepository.findAssignmentsByTaskId(
    task.id,
  );
  const activeEmployeeIds = new Set(
    existingAssignments
      .filter((assignment) => isActiveAssignmentStatus(assignment.status))
      .map((assignment) => assignment.employeeId),
  );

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

      if (activeEmployeeIds.has(employee.id)) {
        throw duplicateAssignee();
      }

      return {
        employeeId: employee.id,
        assignedBy: actor.id,
        responsibilityTitle: assignment.responsibilityTitle ?? null,
        responsibilityDescription:
          assignment.responsibilityDescription ?? null,
        assignmentType: resolveAssignmentTypeForMode(
          task.responsibilityMode,
          assignment.assignmentType,
        ),
      };
    },
  );

  let created;
  try {
    created = await taskAssignmentsRepository.addAssignments(
      task.id,
      assignments,
      actor.id,
    );
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw duplicateAssignee();
    }
    throw err;
  }

  return created.map((assignment) => {
    const employee = employeeById.get(assignment.employeeId);
    if (!employee) {
      throw new Error("Assigned employee disappeared while adding assignments");
    }
    return tasksRepository.toAssignmentView(assignment, employee);
  });
}

export async function updateAssignment(
  actor: AuthenticatedUser,
  assignmentId: string,
  input: UpdateAssignmentBody,
): Promise<TaskAssignmentView> {
  if (!roleHasPermission(actor.role, PERMISSIONS.TASKS_UPDATE_MANAGED)) {
    throw forbidden();
  }

  const assignment = await tasksRepository.findAssignmentById(assignmentId);
  if (!assignment) {
    throw assignmentNotFound();
  }

  const task = await tasksRepository.findTaskById(assignment.taskId);
  if (!task) {
    throw taskNotFound();
  }

  if (task.createdBy !== actor.id) {
    throw forbidden("Only the assigning supervisor can update this assignment");
  }

  if (task.status !== "active") {
    throw taskNotActive();
  }

  if (!isActiveAssignmentStatus(assignment.status)) {
    throw assignmentNotActive();
  }

  const changes: UpdateAssignmentRecord = {};
  const previousValues: Record<string, unknown> = {};
  const newValues: Record<string, unknown> = {};

  if (
    input.responsibilityTitle !== undefined &&
    input.responsibilityTitle !== assignment.responsibilityTitle
  ) {
    changes.responsibilityTitle = input.responsibilityTitle;
    previousValues.responsibilityTitle = assignment.responsibilityTitle;
    newValues.responsibilityTitle = input.responsibilityTitle;
  }

  if (
    input.responsibilityDescription !== undefined &&
    input.responsibilityDescription !== assignment.responsibilityDescription
  ) {
    changes.responsibilityDescription = input.responsibilityDescription;
    previousValues.responsibilityDescription =
      assignment.responsibilityDescription;
    newValues.responsibilityDescription = input.responsibilityDescription;
  }

  if (input.assignmentType !== undefined) {
    const assignmentType = resolveAssignmentTypeForMode(
      task.responsibilityMode,
      input.assignmentType,
    );
    if (assignmentType !== assignment.assignmentType) {
      changes.assignmentType = assignmentType;
      previousValues.assignmentType = assignment.assignmentType;
      newValues.assignmentType = assignmentType;
    }
  }

  if (Object.keys(changes).length === 0) {
    return getAssignmentViewOrThrow(assignment.id);
  }

  const history: TaskHistoryEntry[] = [
    {
      taskId: task.id,
      assignmentId: assignment.id,
      actorId: actor.id,
      action: "assignment_updated",
      previousValues,
      newValues,
      reason: input.reason ?? null,
    },
  ];

  const updated =
    await taskAssignmentsRepository.updateAssignmentWithHistory(
      assignment.id,
      changes,
      history,
    );
  if (!updated) {
    throw assignmentNotActive();
  }

  return getAssignmentViewOrThrow(updated.id);
}

export async function cancelAssignment(
  actor: AuthenticatedUser,
  assignmentId: string,
  input: CancelAssignmentBody,
): Promise<TaskAssignmentView> {
  const assignment = await tasksRepository.findAssignmentById(assignmentId);
  if (!assignment) {
    throw assignmentNotFound();
  }

  const task = await tasksRepository.findTaskById(assignment.taskId);
  if (!task) {
    throw taskNotFound();
  }

  if (!canCancelTask(actor, { createdBy: task.createdBy })) {
    throw forbidden("You do not have permission to cancel this assignment");
  }

  if (task.status !== "active") {
    throw taskNotActive();
  }

  if (!isActiveAssignmentStatus(assignment.status)) {
    throw assignmentNotActive();
  }

  const updated = await taskAssignmentsRepository.cancelAssignment(
    assignment,
    actor.id,
    input.reason,
  );
  if (!updated) {
    throw assignmentNotActive();
  }

  return getAssignmentViewOrThrow(updated.id);
}

export async function reassignAssignment(
  actor: AuthenticatedUser,
  assignmentId: string,
  input: ReassignAssignmentBody,
): Promise<TaskAssignmentView> {
  const assignment = await tasksRepository.findAssignmentById(assignmentId);
  if (!assignment) {
    throw assignmentNotFound();
  }

  const task = await tasksRepository.findTaskById(assignment.taskId);
  if (!task) {
    throw taskNotFound();
  }

  if (!canReassignTask(actor, { createdBy: task.createdBy })) {
    throw forbidden("You do not have permission to reassign this assignment");
  }

  if (task.status !== "active") {
    throw taskNotActive();
  }

  if (!isActiveAssignmentStatus(assignment.status)) {
    throw assignmentNotActive();
  }

  if (input.employeeId === assignment.employeeId) {
    throw invalidAssignee(
      "Replacement employee must differ from the current assignee",
    );
  }

  const employees = await usersRepository.findUsersByIds([input.employeeId]);
  const employee = employees[0];
  if (!employee || !employee.isActive || employee.role !== "staff") {
    throw invalidAssignee(
      "Replacement assignee must be an active staff employee",
    );
  }

  const canAssignAcrossDepartments =
    roleHasPermission(actor.role, PERMISSIONS.TASKS_ASSIGN_CROSS_DEPARTMENT) ||
    roleHasPermission(actor.role, PERMISSIONS.TASKS_REASSIGN_INTERVENE);
  if (
    employee.departmentId !== actor.departmentId &&
    !canAssignAcrossDepartments
  ) {
    throw forbidden("You cannot assign tasks outside your department");
  }

  const taskAssignments = await tasksRepository.findAssignmentsByTaskId(
    task.id,
  );
  const alreadyActive = taskAssignments.some(
    (candidate) =>
      candidate.employeeId === employee.id &&
      isActiveAssignmentStatus(candidate.status),
  );
  if (alreadyActive) {
    throw duplicateAssignee();
  }

  const assignmentType = resolveAssignmentTypeForMode(
    task.responsibilityMode,
    input.assignmentType ?? assignment.assignmentType,
  );

  let outcome;
  try {
    outcome = await taskAssignmentsRepository.reassignAssignment(
      assignment,
      {
        employeeId: employee.id,
        assignedBy: actor.id,
        responsibilityTitle:
          input.responsibilityTitle !== undefined
            ? input.responsibilityTitle
            : assignment.responsibilityTitle,
        responsibilityDescription:
          input.responsibilityDescription !== undefined
            ? input.responsibilityDescription
            : assignment.responsibilityDescription,
        assignmentType,
      },
      actor.id,
      input.reason,
    );
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw duplicateAssignee();
    }
    throw err;
  }

  if (outcome.type === "task_not_active") {
    throw taskNotActive();
  }
  if (outcome.type === "assignment_not_active") {
    throw assignmentNotActive();
  }
  if (outcome.type === "report_pending") {
    throw reportPendingReview();
  }

  return tasksRepository.toAssignmentView(outcome.assignment, employee);
}

function invalidTransitionMessage(action: AssignmentExecutionAction): string {
  if (action === "start") {
    return "Only assigned assignments can be started";
  }
  if (action === "pause") {
    return "Only in-progress assignments can be paused";
  }
  return "Only paused assignments can be resumed";
}

export async function executeAssignment(
  actor: AuthenticatedUser,
  assignmentId: string,
  action: AssignmentExecutionAction,
): Promise<TaskAssignmentView> {
  if (!roleHasPermission(actor.role, PERMISSIONS.ASSIGNMENTS_EXECUTE)) {
    throw forbidden();
  }

  const assignment = await tasksRepository.findAssignmentById(assignmentId);
  if (!assignment) {
    throw assignmentNotFound();
  }

  if (
    !canExecuteAssignment(actor, {
      employeeId: assignment.employeeId,
    })
  ) {
    throw forbidden("Only the assigned employee can execute this assignment");
  }

  const task = await tasksRepository.findTaskById(assignment.taskId);
  if (!task) {
    throw taskNotFound();
  }

  if (task.status !== "active") {
    throw taskNotActive();
  }

  const outcome = await taskExecutionRepository.executeAssignmentTransition({
    assignmentId,
    actorId: actor.id,
    action,
  });

  if (outcome.type === "not_found") {
    throw assignmentNotFound();
  }
  if (outcome.type === "task_not_active") {
    throw taskNotActive();
  }
  if (outcome.type === "invalid_transition") {
    throw invalidAssignmentTransition(invalidTransitionMessage(action));
  }
  if (outcome.type === "active_timer") {
    throw activeTimerExists();
  }
  if (outcome.type === "report_pending") {
    throw reportPendingReview();
  }

  return getAssignmentViewOrThrow(outcome.assignment.id);
}

export async function updateAssignmentProgress(
  actor: AuthenticatedUser,
  assignmentId: string,
  input: UpdateAssignmentProgressBody,
): Promise<TaskAssignmentView> {
  if (!roleHasPermission(actor.role, PERMISSIONS.ASSIGNMENTS_EXECUTE)) {
    throw forbidden();
  }

  const assignment = await tasksRepository.findAssignmentById(assignmentId);
  if (!assignment) {
    throw assignmentNotFound();
  }

  if (
    !canExecuteAssignment(actor, {
      employeeId: assignment.employeeId,
    })
  ) {
    throw forbidden("Only the assigned employee can update progress");
  }

  const task = await tasksRepository.findTaskById(assignment.taskId);
  if (!task) {
    throw taskNotFound();
  }

  if (task.status !== "active") {
    throw taskNotActive();
  }

  const outcome = await taskExecutionRepository.updateAssignmentProgress({
    assignmentId,
    actorId: actor.id,
    progressPercent: input.progressPercent,
    note: input.note,
  });

  if (outcome.type === "not_found") {
    throw assignmentNotFound();
  }
  if (outcome.type === "task_not_active") {
    throw taskNotActive();
  }
  if (outcome.type === "invalid_transition") {
    throw invalidAssignmentTransition(
      "Only in-progress assignments can update progress",
    );
  }
  if (outcome.type === "report_pending") {
    throw reportPendingReview();
  }

  return getAssignmentViewOrThrow(outcome.assignment.id);
}
