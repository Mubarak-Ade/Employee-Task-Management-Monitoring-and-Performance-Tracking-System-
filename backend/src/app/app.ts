import express from "express";
import { errorHandler, notFoundHandler } from "./middleware/error-handler.js";
import { requestLogger } from "./middleware/request-logger.js";
import { healthRouter } from "./routes/health.js";
import { authRouter } from "../modules/auth/auth.routes.js";
import { departmentsRouter } from "../modules/departments/departments.routes.js";
import { usersRouter } from "../modules/users/users.routes.js";

export function createApp() {
  const app = express();

  app.disable("x-powered-by");
  app.use(requestLogger);
  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ extended: true }));

  app.use("/health", healthRouter);
  app.use("/api/v1/auth", authRouter);
  app.use("/api/v1/users", usersRouter);
  app.use("/api/v1/departments", departmentsRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
