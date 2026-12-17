import { pgEnum } from "drizzle-orm/pg-core";

export const userRoleEnum = pgEnum("user_role", [
  "super_admin",
  "supervisor",
  "staff",
]);

export type UserRole = (typeof userRoleEnum.enumValues)[number];
