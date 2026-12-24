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
  createUser,
  getUser,
  listUsers,
  resendInvitation,
  revokeInvitation,
  sendPasswordReset,
  updateUser,
} from "./users.controller.js";
import {
  createUserBodySchema,
  listUsersQuerySchema,
  updateUserBodySchema,
  userIdParamsSchema,
} from "./users.schemas.js";

export const usersRouter = Router();

usersRouter.use(requireAuth);

usersRouter.get(
  "/",
  requireAnyPermission(
    PERMISSIONS.EMPLOYEES_VIEW_ALL,
    PERMISSIONS.EMPLOYEES_VIEW_DEPARTMENT,
    PERMISSIONS.EMPLOYEES_VIEW_SELF,
  ),
  validateQuery(listUsersQuerySchema),
  listUsers,
);

usersRouter.post(
  "/",
  requireAnyPermission(
    PERMISSIONS.EMPLOYEES_MANAGE_ALL,
    PERMISSIONS.EMPLOYEES_MANAGE_DEPARTMENT,
  ),
  validateBody(createUserBodySchema),
  createUser,
);

usersRouter.get(
  "/:id",
  requireAnyPermission(
    PERMISSIONS.EMPLOYEES_VIEW_ALL,
    PERMISSIONS.EMPLOYEES_VIEW_DEPARTMENT,
    PERMISSIONS.EMPLOYEES_VIEW_SELF,
  ),
  validateParams(userIdParamsSchema),
  getUser,
);

usersRouter.patch(
  "/:id",
  requireAnyPermission(
    PERMISSIONS.EMPLOYEES_MANAGE_ALL,
    PERMISSIONS.EMPLOYEES_MANAGE_DEPARTMENT,
  ),
  validateParams(userIdParamsSchema),
  validateBody(updateUserBodySchema),
  updateUser,
);

usersRouter.post(
  "/:id/invitation",
  requireAnyPermission(
    PERMISSIONS.EMPLOYEES_MANAGE_ALL,
    PERMISSIONS.EMPLOYEES_MANAGE_DEPARTMENT,
  ),
  validateParams(userIdParamsSchema),
  resendInvitation,
);

usersRouter.delete(
  "/:id/invitation",
  requireAnyPermission(
    PERMISSIONS.EMPLOYEES_MANAGE_ALL,
    PERMISSIONS.EMPLOYEES_MANAGE_DEPARTMENT,
  ),
  validateParams(userIdParamsSchema),
  revokeInvitation,
);

usersRouter.post(
  "/:id/password-reset",
  requireAnyPermission(
    PERMISSIONS.EMPLOYEES_MANAGE_ALL,
    PERMISSIONS.EMPLOYEES_MANAGE_DEPARTMENT,
  ),
  validateParams(userIdParamsSchema),
  sendPasswordReset,
);
