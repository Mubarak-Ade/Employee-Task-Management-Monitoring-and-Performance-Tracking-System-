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
  createDailyReport,
  getDailyReportDetail,
  getDailyReportReviews,
  listDailyReports,
  reviewDailyReport,
  submitDailyReport,
  updateDailyReport,
} from "./daily-reports.controller.js";
import {
  createDailyReportBodySchema,
  dailyReportIdParamsSchema,
  listDailyReportsQuerySchema,
  reviewDailyReportBodySchema,
  updateDailyReportBodySchema,
} from "./daily-reports.schemas.js";

export const dailyReportsRouter = Router();

dailyReportsRouter.use(requireAuth);

dailyReportsRouter.post(
  "/",
  requirePermission(PERMISSIONS.DAILY_REPORTS_SUBMIT),
  validateBody(createDailyReportBodySchema),
  createDailyReport,
);

dailyReportsRouter.get(
  "/",
  requireAnyPermission(
    PERMISSIONS.DAILY_REPORTS_SUBMIT,
    PERMISSIONS.DAILY_REPORTS_REVIEW_DEPARTMENT,
    PERMISSIONS.DAILY_REPORTS_OVERSIGHT,
  ),
  validateQuery(listDailyReportsQuerySchema),
  listDailyReports,
);

dailyReportsRouter.patch(
  "/:id",
  requirePermission(PERMISSIONS.DAILY_REPORTS_SUBMIT),
  validateParams(dailyReportIdParamsSchema),
  validateBody(updateDailyReportBodySchema),
  updateDailyReport,
);

dailyReportsRouter.post(
  "/:id/submit",
  requirePermission(PERMISSIONS.DAILY_REPORTS_SUBMIT),
  validateParams(dailyReportIdParamsSchema),
  submitDailyReport,
);

dailyReportsRouter.get(
  "/:id",
  requirePermission(PERMISSIONS.DAILY_REPORTS_VIEW),
  validateParams(dailyReportIdParamsSchema),
  getDailyReportDetail,
);

dailyReportsRouter.post(
  "/:id/reviews",
  requireAnyPermission(
    PERMISSIONS.DAILY_REPORTS_REVIEW_DEPARTMENT,
    PERMISSIONS.DAILY_REPORTS_OVERSIGHT,
  ),
  validateParams(dailyReportIdParamsSchema),
  validateBody(reviewDailyReportBodySchema),
  reviewDailyReport,
);

dailyReportsRouter.get(
  "/:id/reviews",
  requirePermission(PERMISSIONS.DAILY_REPORTS_VIEW),
  validateParams(dailyReportIdParamsSchema),
  getDailyReportReviews,
);
