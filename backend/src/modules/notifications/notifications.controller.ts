import type { Request, Response } from "express";
import { sendSuccess } from "../../shared/http/api-response.js";
import type {
  ListNotificationsQuery,
  NotificationIdParams,
} from "./notifications.schemas.js";
import {
  listNotifications as listNotificationsService,
  markNotificationRead as markNotificationReadService,
} from "./notifications.service.js";

export async function listNotifications(
  req: Request,
  res: Response,
): Promise<void> {
  const query = req.validatedQuery as ListNotificationsQuery;
  const result = await listNotificationsService(req.user!, query);
  sendSuccess(
    res,
    {
      notifications: result.notifications,
      unreadCount: result.unreadCount,
    },
    { meta: { pagination: result.pagination } },
  );
}

export async function markNotificationRead(
  req: Request,
  res: Response,
): Promise<void> {
  const { id } = req.validatedParams as NotificationIdParams;
  const notification = await markNotificationReadService(req.user!, id);
  sendSuccess(res, notification);
}
