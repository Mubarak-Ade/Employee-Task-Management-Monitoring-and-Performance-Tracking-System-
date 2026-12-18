import type { Request, Response } from "express";
import { sendCreated, sendSuccess } from "../../shared/http/api-response.js";
import {
  addTaskAssignments as addTaskAssignmentsService,
  cancelAssignment as cancelAssignmentService,
  reassignAssignment as reassignAssignmentService,
  updateAssignment as updateAssignmentService,
} from "./task-assignments.service.js";
import type {
  AddTaskAssignmentsBody,
  AssignmentIdParams,
  CancelAssignmentBody,
  ReassignAssignmentBody,
  UpdateAssignmentBody,
} from "./task-assignments.schemas.js";
import type { TaskIdParams } from "./tasks.schemas.js";

export async function addTaskAssignments(
  req: Request,
  res: Response,
): Promise<void> {
  const { id } = req.validatedParams as TaskIdParams;
  const assignments = await addTaskAssignmentsService(
    req.user!,
    id,
    req.body as AddTaskAssignmentsBody,
  );
  sendCreated(res, assignments);
}

export async function updateAssignment(
  req: Request,
  res: Response,
): Promise<void> {
  const { id } = req.validatedParams as AssignmentIdParams;
  const assignment = await updateAssignmentService(
    req.user!,
    id,
    req.body as UpdateAssignmentBody,
  );
  sendSuccess(res, assignment);
}

export async function cancelAssignment(
  req: Request,
  res: Response,
): Promise<void> {
  const { id } = req.validatedParams as AssignmentIdParams;
  const assignment = await cancelAssignmentService(
    req.user!,
    id,
    req.body as CancelAssignmentBody,
  );
  sendSuccess(res, assignment);
}

export async function reassignAssignment(
  req: Request,
  res: Response,
): Promise<void> {
  const { id } = req.validatedParams as AssignmentIdParams;
  const assignment = await reassignAssignmentService(
    req.user!,
    id,
    req.body as ReassignAssignmentBody,
  );
  sendCreated(res, assignment);
}
