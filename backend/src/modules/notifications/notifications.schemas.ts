import { z } from "zod";

export const notificationStatusFilterSchema = z.enum(["all", "unread", "read"]);

export const listNotificationsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: notificationStatusFilterSchema.default("all"),
  type: z.string().trim().min(1).max(100).optional(),
});

export const notificationIdParamsSchema = z.object({
  id: z.uuid(),
});

export type NotificationStatusFilter = z.infer<
  typeof notificationStatusFilterSchema
>;
export type ListNotificationsQuery = z.infer<
  typeof listNotificationsQuerySchema
>;
export type NotificationIdParams = z.infer<
  typeof notificationIdParamsSchema
>;
