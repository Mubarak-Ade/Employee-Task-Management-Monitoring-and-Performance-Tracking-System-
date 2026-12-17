import { Router } from "express";
import { validateBody } from "../../app/middleware/validate.js";
import { login, logout, me, refresh } from "./auth.controller.js";
import { requireAuth } from "./auth.middleware.js";
import { loginBodySchema } from "./auth.schemas.js";

export const authRouter = Router();

authRouter.post("/login", validateBody(loginBodySchema), login);
authRouter.post("/refresh", refresh);
authRouter.post("/logout", requireAuth, logout);
authRouter.get("/me", requireAuth, me);
