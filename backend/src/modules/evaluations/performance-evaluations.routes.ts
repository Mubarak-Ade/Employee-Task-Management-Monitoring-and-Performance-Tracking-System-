import { Router } from "express";
import {
  validateBody,
  validateParams,
  validateQuery,
} from "../../app/middleware/validate.js";
import {
  requireAnyPermission,
  requireAuth,
} from "../auth/auth.middleware.js";
import { PERMISSIONS } from "../auth/auth.permissions.js";
import {
  createEvaluation,
  deleteEvaluation,
  getEvaluation,
  listEvaluations,
  updateEvaluation,
} from "./performance-evaluations.controller.js";
import {
  createEvaluationBodySchema,
  evaluationIdParamsSchema,
  listEvaluationsQuerySchema,
  updateEvaluationBodySchema,
} from "./performance-evaluations.schemas.js";

export const performanceEvaluationsRouter = Router();

performanceEvaluationsRouter.use(requireAuth);

const requirePerformanceView = requireAnyPermission(
  PERMISSIONS.PERFORMANCE_VIEW_ALL,
  PERMISSIONS.PERFORMANCE_VIEW_TEAM,
  PERMISSIONS.PERFORMANCE_VIEW_SELF,
);

const requirePerformanceEvaluate = requireAnyPermission(
  PERMISSIONS.PERFORMANCE_EVALUATE_TEAM,
  PERMISSIONS.PERFORMANCE_EVALUATE_ALL,
);

performanceEvaluationsRouter.get(
  "/",
  requirePerformanceView,
  validateQuery(listEvaluationsQuerySchema),
  listEvaluations,
);

performanceEvaluationsRouter.get(
  "/:id",
  requirePerformanceView,
  validateParams(evaluationIdParamsSchema),
  getEvaluation,
);

performanceEvaluationsRouter.post(
  "/",
  requirePerformanceEvaluate,
  validateBody(createEvaluationBodySchema),
  createEvaluation,
);

performanceEvaluationsRouter.patch(
  "/:id",
  requirePerformanceEvaluate,
  validateParams(evaluationIdParamsSchema),
  validateBody(updateEvaluationBodySchema),
  updateEvaluation,
);

performanceEvaluationsRouter.delete(
  "/:id",
  requirePerformanceEvaluate,
  validateParams(evaluationIdParamsSchema),
  deleteEvaluation,
);
