import {
  index,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import {
  responsibilityMode,
  taskPriorityEnum,
  taskStatusEnum,
} from "../enums.js";
import { users } from "../identity/users.js";

export const tasks = pgTable(
  "tasks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    title: varchar("title", { length: 200 }).notNull(),
    description: text("description").notNull(),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id),
    priority: taskPriorityEnum("priority").notNull(),
    status: taskStatusEnum("status").notNull().default("active"),
    responsibilityMode: responsibilityMode("responsibility_mode").notNull(),
    originalDeadline: timestamp("original_deadline", {
      withTimezone: true,
    }).notNull(),
    currentDeadline: timestamp("current_deadline", {
      withTimezone: true,
    }).notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    cancellationReason: text("cancellation_reason"),
    clientReference: varchar("client_reference", { length: 100 }),
    shipmentReference: varchar("shipment_reference", { length: 100 }),
    containerNumber: varchar("container_number", { length: 50 }),
    warehouseReference: varchar("warehouse_reference", { length: 100 }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("tasks_created_by_status_idx").on(table.createdBy, table.status),
    index("tasks_current_deadline_idx").on(table.currentDeadline),
  ],
);
