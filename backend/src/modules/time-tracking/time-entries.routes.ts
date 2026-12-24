import { Router } from "express";
import {
  validateBody,
  validateParams,
  validateQuery,
} from "../../app/middleware/validate.js";
import {
  requireAnyPermission,
  requireAuth,
  requirePermission,
} from "../auth/auth.middleware.js";
import { PERMISSIONS } from "../auth/auth.permissions.js";
import {
  createManualTimeEntry,
  listAssignmentTimeEntries,
} from "./time-entries.controller.js";
import {
  assignmentTimeEntriesParamsSchema,
  createManualTimeEntryBodySchema,
  listAssignmentTimeEntriesQuerySchema,
} from "./time-entries.schemas.js";

export const timeEntriesRouter = Router();

timeEntriesRouter.use(requireAuth);

timeEntriesRouter.get(
  "/:id/time-entries",
  requireAnyPermission(
    PERMISSIONS.TIME_ENTRIES_VIEW_ASSIGNED,
    PERMISSIONS.TIME_ENTRIES_VIEW_MANAGED,
    PERMISSIONS.TIME_ENTRIES_VIEW_ALL,
  ),
  validateParams(assignmentTimeEntriesParamsSchema),
  validateQuery(listAssignmentTimeEntriesQuerySchema),
  listAssignmentTimeEntries,
);

timeEntriesRouter.post(
  "/:id/time-entries",
  requirePermission(PERMISSIONS.TIME_ENTRIES_LOG_MANUAL),
  validateParams(assignmentTimeEntriesParamsSchema),
  validateBody(createManualTimeEntryBodySchema),
  createManualTimeEntry,
);
