import { Router } from "express";
import {
  validateBody,
  validateParams,
} from "../../app/middleware/validate.js";
import {
  requireAnyPermission,
  requireAuth,
  requirePermission,
} from "../auth/auth.middleware.js";
import { PERMISSIONS } from "../auth/auth.permissions.js";
import {
  cancelAssignment,
  reassignAssignment,
  updateAssignment,
} from "./task-assignments.controller.js";
import {
  assignmentIdParamsSchema,
  cancelAssignmentBodySchema,
  reassignAssignmentBodySchema,
  updateAssignmentBodySchema,
} from "./task-assignments.schemas.js";

export const taskAssignmentsRouter = Router();

taskAssignmentsRouter.use(requireAuth);

taskAssignmentsRouter.patch(
  "/:id",
  requirePermission(PERMISSIONS.TASKS_UPDATE_MANAGED),
  validateParams(assignmentIdParamsSchema),
  validateBody(updateAssignmentBodySchema),
  updateAssignment,
);

taskAssignmentsRouter.post(
  "/:id/cancel",
  requireAnyPermission(
    PERMISSIONS.TASKS_CANCEL_MANAGED,
    PERMISSIONS.TASKS_CANCEL_ANY,
  ),
  validateParams(assignmentIdParamsSchema),
  validateBody(cancelAssignmentBodySchema),
  cancelAssignment,
);

taskAssignmentsRouter.post(
  "/:id/reassign",
  requireAnyPermission(
    PERMISSIONS.TASKS_REASSIGN,
    PERMISSIONS.TASKS_REASSIGN_INTERVENE,
  ),
  validateParams(assignmentIdParamsSchema),
  validateBody(reassignAssignmentBodySchema),
  reassignAssignment,
);
