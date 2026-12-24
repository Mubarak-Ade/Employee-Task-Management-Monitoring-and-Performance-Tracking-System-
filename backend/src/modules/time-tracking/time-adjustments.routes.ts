import { Router } from "express";
import {
  validateBody,
  validateParams,
} from "../../app/middleware/validate.js";
import {
  requireAnyPermission,
  requireAuth,
} from "../auth/auth.middleware.js";
import { PERMISSIONS } from "../auth/auth.permissions.js";
import {
  createTimeAdjustment,
  decideTimeAdjustment,
  listTimeEntryAdjustments,
} from "./time-adjustments.controller.js";
import {
  createTimeAdjustmentBodySchema,
  decideTimeAdjustmentBodySchema,
  timeAdjustmentParamsSchema,
  timeEntryAdjustmentParamsSchema,
} from "./time-adjustments.schemas.js";

export const timeEntryAdjustmentsRouter = Router();

timeEntryAdjustmentsRouter.use(requireAuth);

timeEntryAdjustmentsRouter.get(
  "/:id/adjustments",
  requireAnyPermission(
    PERMISSIONS.TIME_ENTRIES_VIEW_ASSIGNED,
    PERMISSIONS.TIME_ENTRIES_VIEW_MANAGED,
    PERMISSIONS.TIME_ENTRIES_VIEW_ALL,
  ),
  validateParams(timeEntryAdjustmentParamsSchema),
  listTimeEntryAdjustments,
);

timeEntryAdjustmentsRouter.post(
  "/:id/adjustments",
  requireAnyPermission(
    PERMISSIONS.TIME_ENTRIES_REQUEST_ADJUSTMENT,
    PERMISSIONS.TIME_ENTRIES_REVIEW_ADJUSTMENT,
    PERMISSIONS.TIME_ENTRIES_INTERVENE,
  ),
  validateParams(timeEntryAdjustmentParamsSchema),
  validateBody(createTimeAdjustmentBodySchema),
  createTimeAdjustment,
);

export const timeAdjustmentsRouter = Router();

timeAdjustmentsRouter.use(requireAuth);

timeAdjustmentsRouter.patch(
  "/:id",
  requireAnyPermission(
    PERMISSIONS.TIME_ENTRIES_REQUEST_ADJUSTMENT,
    PERMISSIONS.TIME_ENTRIES_REVIEW_ADJUSTMENT,
    PERMISSIONS.TIME_ENTRIES_INTERVENE,
  ),
  validateParams(timeAdjustmentParamsSchema),
  validateBody(decideTimeAdjustmentBodySchema),
  decideTimeAdjustment,
);
