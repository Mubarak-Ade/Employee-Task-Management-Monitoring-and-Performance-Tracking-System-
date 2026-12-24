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
  getTaskReportReviews,
  listTaskReports,
  reviewTaskReport,
  submitTaskReport,
} from "./task-reports.controller.js";
import {
  assignmentReportsParamsSchema,
  reviewTaskReportBodySchema,
  submitTaskReportBodySchema,
  taskReportParamsSchema,
} from "./task-reports.schemas.js";

export const assignmentTaskReportsRouter = Router();

assignmentTaskReportsRouter.use(requireAuth);

assignmentTaskReportsRouter.post(
  "/:id/reports",
  requirePermission(PERMISSIONS.TASK_REPORTS_SUBMIT),
  validateParams(assignmentReportsParamsSchema),
  validateBody(submitTaskReportBodySchema),
  submitTaskReport,
);

assignmentTaskReportsRouter.get(
  "/:id/reports",
  requirePermission(PERMISSIONS.TASK_REPORTS_VIEW),
  validateParams(assignmentReportsParamsSchema),
  listTaskReports,
);

export const taskReportsRouter = Router();

taskReportsRouter.use(requireAuth);

taskReportsRouter.get(
  "/:id/reviews",
  requirePermission(PERMISSIONS.TASK_REPORTS_VIEW),
  validateParams(taskReportParamsSchema),
  getTaskReportReviews,
);

taskReportsRouter.post(
  "/:id/reviews",
  requireAnyPermission(
    PERMISSIONS.TASK_REPORTS_REVIEW_ASSIGNED,
    PERMISSIONS.TASK_REPORTS_OVERSIGHT,
  ),
  validateParams(taskReportParamsSchema),
  validateBody(reviewTaskReportBodySchema),
  reviewTaskReport,
);
