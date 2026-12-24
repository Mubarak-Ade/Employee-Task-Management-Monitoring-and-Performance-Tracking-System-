import { Router } from "express";
import {
  validateParams,
  validateQuery,
} from "../../app/middleware/validate.js";
import {
  requireAnyPermission,
  requireAuth,
} from "../auth/auth.middleware.js";
import { PERMISSIONS } from "../auth/auth.permissions.js";
import {
  getDepartmentAnalytics,
  getEmployeeAnalytics,
  getOverview,
  getTaskAnalytics,
} from "./analytics.controller.js";
import {
  analyticsIdParamsSchema,
  analyticsPeriodQuerySchema,
  departmentAnalyticsQuerySchema,
} from "./analytics.schemas.js";

export const analyticsRouter = Router();

analyticsRouter.use(requireAuth);

const requirePerformanceView = requireAnyPermission(
  PERMISSIONS.PERFORMANCE_VIEW_ALL,
  PERMISSIONS.PERFORMANCE_VIEW_TEAM,
  PERMISSIONS.PERFORMANCE_VIEW_SELF,
);

analyticsRouter.get(
  "/overview",
  requirePerformanceView,
  validateQuery(analyticsPeriodQuerySchema),
  getOverview,
);

analyticsRouter.get(
  "/tasks",
  requirePerformanceView,
  validateQuery(analyticsPeriodQuerySchema),
  getTaskAnalytics,
);

analyticsRouter.get(
  "/employees/:id",
  requirePerformanceView,
  validateParams(analyticsIdParamsSchema),
  validateQuery(analyticsPeriodQuerySchema),
  getEmployeeAnalytics,
);

analyticsRouter.get(
  "/departments/:id",
  requirePerformanceView,
  validateParams(analyticsIdParamsSchema),
  validateQuery(departmentAnalyticsQuerySchema),
  getDepartmentAnalytics,
);
