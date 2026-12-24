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
  createReassignmentRequest,
  decideReassignmentRequest,
  listReassignmentRequests,
} from "./reassignment-requests.controller.js";
import {
  createReassignmentRequestBodySchema,
  decideReassignmentRequestBodySchema,
  listReassignmentRequestsQuerySchema,
  reassignmentRequestIdParamsSchema,
} from "./reassignment-requests.schemas.js";

export const reassignmentRequestsRouter = Router();

reassignmentRequestsRouter.use(requireAuth);

reassignmentRequestsRouter.get(
  "/",
  requireAnyPermission(
    PERMISSIONS.TASKS_REASSIGN,
    PERMISSIONS.TASKS_REASSIGN_INTERVENE,
    PERMISSIONS.TASKS_REQUEST_REASSIGNMENT,
  ),
  validateQuery(listReassignmentRequestsQuerySchema),
  listReassignmentRequests,
);

reassignmentRequestsRouter.post(
  "/",
  requirePermission(PERMISSIONS.TASKS_REQUEST_REASSIGNMENT),
  validateBody(createReassignmentRequestBodySchema),
  createReassignmentRequest,
);

reassignmentRequestsRouter.patch(
  "/:id",
  requireAnyPermission(
    PERMISSIONS.TASKS_REASSIGN,
    PERMISSIONS.TASKS_REASSIGN_INTERVENE,
    PERMISSIONS.TASKS_REQUEST_REASSIGNMENT,
  ),
  validateParams(reassignmentRequestIdParamsSchema),
  validateBody(decideReassignmentRequestBodySchema),
  decideReassignmentRequest,
);
