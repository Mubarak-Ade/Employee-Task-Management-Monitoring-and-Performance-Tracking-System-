import { Router } from "express";
import {
  validateParams,
  validateQuery,
} from "../../app/middleware/validate.js";
import {
  requireAuth,
  requirePermission,
} from "../auth/auth.middleware.js";
import { PERMISSIONS } from "../auth/auth.permissions.js";
import {
  listNotifications,
  markNotificationRead,
} from "./notifications.controller.js";
import {
  listNotificationsQuerySchema,
  notificationIdParamsSchema,
} from "./notifications.schemas.js";

export const notificationsRouter = Router();

notificationsRouter.use(requireAuth);

notificationsRouter.get(
  "/",
  requirePermission(PERMISSIONS.NOTIFICATIONS_MANAGE_OWN),
  validateQuery(listNotificationsQuerySchema),
  listNotifications,
);

notificationsRouter.patch(
  "/:id/read",
  requirePermission(PERMISSIONS.NOTIFICATIONS_MANAGE_OWN),
  validateParams(notificationIdParamsSchema),
  markNotificationRead,
);
