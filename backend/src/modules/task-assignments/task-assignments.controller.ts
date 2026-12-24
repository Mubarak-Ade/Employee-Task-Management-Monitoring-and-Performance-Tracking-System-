import type { Request, Response } from "express";
import { sendCreated, sendSuccess } from "../../shared/http/api-response.js";
import {
  addTaskAssignments as addTaskAssignmentsService,
  cancelAssignment as cancelAssignmentService,
  executeAssignment as executeAssignmentService,
  reassignAssignment as reassignAssignmentService,
  updateAssignment as updateAssignmentService,
  updateAssignmentProgress as updateAssignmentProgressService,
} from "./task-assignments.service.js";
import type {
  AddTaskAssignmentsBody,
  AssignmentIdParams,
  CancelAssignmentBody,
  ReassignAssignmentBody,
  UpdateAssignmentBody,
  UpdateAssignmentProgressBody,
} from "./task-assignments.schemas.js";
import type { TaskIdParams } from "../tasks/tasks.schemas.js";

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

async function transitionAssignment(
  req: Request,
  res: Response,
  action: "start" | "pause" | "resume",
): Promise<void> {
  const { id } = req.validatedParams as AssignmentIdParams;
  const assignment = await executeAssignmentService(req.user!, id, action);
  sendSuccess(res, assignment);
}

export async function startAssignment(
  req: Request,
  res: Response,
): Promise<void> {
  await transitionAssignment(req, res, "start");
}

export async function pauseAssignment(
  req: Request,
  res: Response,
): Promise<void> {
  await transitionAssignment(req, res, "pause");
}

export async function resumeAssignment(
  req: Request,
  res: Response,
): Promise<void> {
  await transitionAssignment(req, res, "resume");
}

export async function updateAssignmentProgress(
  req: Request,
  res: Response,
): Promise<void> {
  const { id } = req.validatedParams as AssignmentIdParams;
  const assignment = await updateAssignmentProgressService(
    req.user!,
    id,
    req.body as UpdateAssignmentProgressBody,
  );
  sendSuccess(res, assignment);
}
