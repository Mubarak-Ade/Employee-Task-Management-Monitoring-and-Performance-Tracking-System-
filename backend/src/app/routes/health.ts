import { Router } from "express";
import { checkDatabaseConnection } from "../../db/index.js";

export const healthRouter = Router();

healthRouter.get("/", async (_req, res, next) => {
  try {
    await checkDatabaseConnection();
    res.json({ status: "ok", database: "connected" });
  } catch (err) {
    next(err);
  }
});
