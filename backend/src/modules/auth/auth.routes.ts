import { Router } from "express";
import { validateBody, validateParams } from "../../app/middleware/validate.js";
import {
  activateAccount,
  forgotPassword,
  getActivationInfo,
  getPasswordResetInfo,
  login,
  logout,
  me,
  refresh,
  resetPassword,
} from "./auth.controller.js";
import { requireAuth } from "./auth.middleware.js";
import {
  accountTokenParamsSchema,
  activateAccountBodySchema,
  forgotPasswordBodySchema,
  loginBodySchema,
  resetPasswordBodySchema,
} from "./auth.schemas.js";

export const authRouter = Router();

authRouter.post("/login", validateBody(loginBodySchema), login);
authRouter.post("/refresh", refresh);
authRouter.post("/logout", requireAuth, logout);
authRouter.get("/me", requireAuth, me);

authRouter.get(
  "/activation/:token",
  validateParams(accountTokenParamsSchema),
  getActivationInfo,
);
authRouter.post(
  "/activation",
  validateBody(activateAccountBodySchema),
  activateAccount,
);
authRouter.post(
  "/forgot-password",
  validateBody(forgotPasswordBodySchema),
  forgotPassword,
);
authRouter.get(
  "/password-reset/:token",
  validateParams(accountTokenParamsSchema),
  getPasswordResetInfo,
);
authRouter.post(
  "/password-reset",
  validateBody(resetPasswordBodySchema),
  resetPassword,
);
