import express from "express";
import { createCorsMiddleware } from "./middleware/cors.js";
import { errorHandler, notFoundHandler } from "./middleware/error-handler.js";
import { requestLogger } from "./middleware/request-logger.js";
import { healthRouter } from "./routes/health.js";
import { analyticsRouter } from "../modules/analytics/analytics.routes.js";
import { authRouter } from "../modules/auth/auth.routes.js";
import { attachmentsRouter } from "../modules/attachments/attachments.routes.js";
import { dailyReportsRouter } from "../modules/daily-reports/daily-reports.routes.js";
import { departmentsRouter } from "../modules/departments/departments.routes.js";
import { performanceEvaluationsRouter } from "../modules/evaluations/performance-evaluations.routes.js";
import { reassignmentRequestsRouter } from "../modules/reassignment_requests/reassignment-requests.routes.js";
import { taskAssignmentsRouter } from "../modules/task-assignments/task-assignments.routes.js";
import {
  assignmentTaskReportsRouter,
  taskReportsRouter,
} from "../modules/task-reports/task-reports.routes.js";
import { tasksRouter } from "../modules/tasks/tasks.routes.js";
import { notificationsRouter } from "../modules/notifications/notifications.routes.js";
import {
  timeAdjustmentsRouter,
  timeEntryAdjustmentsRouter,
} from "../modules/time-tracking/time-adjustments.routes.js";
import { timeEntriesRouter } from "../modules/time-tracking/time-entries.routes.js";
import { usersRouter } from "../modules/users/users.routes.js";

export function createApp() {
  const app = express();

  app.disable("x-powered-by");
  app.use(requestLogger);
  app.use(createCorsMiddleware());
  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ extended: true }));

  app.use("/health", healthRouter);
  app.use("/api/v1/auth", authRouter);
  app.use("/api/v1/users", usersRouter);
  app.use("/api/v1/departments", departmentsRouter);
  app.use("/api/v1/tasks", tasksRouter);
  app.use("/api/v1/assignments", taskAssignmentsRouter);
  app.use("/api/v1/assignments", assignmentTaskReportsRouter);
  app.use("/api/v1/assignments", timeEntriesRouter);
  app.use("/api/v1/task-reports", taskReportsRouter);
  app.use("/api/v1/daily-reports", dailyReportsRouter);
  app.use("/api/v1/attachments", attachmentsRouter);
  app.use("/api/v1/time-entries", timeEntryAdjustmentsRouter);
  app.use("/api/v1/time-adjustments", timeAdjustmentsRouter);
  app.use("/api/v1/reassignment-requests", reassignmentRequestsRouter);
  app.use("/api/v1/notifications", notificationsRouter);
  app.use("/api/v1/analytics", analyticsRouter);
  app.use("/api/v1/performance-evaluations", performanceEvaluationsRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
