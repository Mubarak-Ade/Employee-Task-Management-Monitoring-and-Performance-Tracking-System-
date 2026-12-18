import { sql } from "drizzle-orm";
import {
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { reassignmentStatusEnum } from "../enums.js";
import { users } from "../identity/users.js";
import { taskAssignments } from "./task_assignments.js";

export const reassignmentRequests = pgTable(
  "reassignment_requests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    assignmentId: uuid("assignment_id")
      .notNull()
      .references(() => taskAssignments.id, { onDelete: "cascade" }),
    requestedBy: uuid("requested_by")
      .notNull()
      .references(() => users.id),
    reason: text("reason").notNull(),
    status: reassignmentStatusEnum("status").notNull().default("pending"),
    reviewedBy: uuid("reviewed_by").references(() => users.id),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    decisionNote: text("decision_note"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("reassignment_requests_assignment_status_idx").on(
      table.assignmentId,
      table.status,
    ),
    index("reassignment_requests_requested_by_created_at_idx").on(
      table.requestedBy,
      table.createdAt,
    ),
    uniqueIndex("reassignment_requests_pending_assignment_idx")
      .on(table.assignmentId)
      .where(sql`${table.status} = 'pending'`),
  ],
);
