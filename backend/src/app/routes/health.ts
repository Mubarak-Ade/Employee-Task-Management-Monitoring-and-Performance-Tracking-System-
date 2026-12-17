import { Router } from "express";
import { sendSuccess } from "../../shared/http/api-response.js";
import { checkDatabaseConnection } from "../../db/index.js";

export const healthRouter = Router();

healthRouter.get("/", async (_req, res, next) => {
  try {
    await checkDatabaseConnection();
    sendSuccess(res, { status: "ok", database: "connected" });
  } catch (err) {
    next(err);
  }
});
