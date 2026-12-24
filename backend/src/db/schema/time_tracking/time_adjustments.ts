import { sql } from "drizzle-orm";
import {
  check,
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { adjustmentStatus } from "../enums.js";
import { users } from "../identity/users.js";
import { timeEntries } from "./time_entries.js";

export const timeAdjustments = pgTable(
  "time_adjustments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    timeEntryId: uuid("time_entry_id")
      .notNull()
      .references(() => timeEntries.id, { onDelete: "cascade" }),
    requestedBy: uuid("requested_by")
      .notNull()
      .references(() => users.id),
    reviewedBy: uuid("reviewed_by").references(() => users.id),
    previousStartedAt: timestamp("previous_started_at", {
      withTimezone: true,
    }).notNull(),
    previousEndedAt: timestamp("previous_ended_at", { withTimezone: true }),
    newStartedAt: timestamp("new_started_at", {
      withTimezone: true,
    }).notNull(),
    newEndedAt: timestamp("new_ended_at", { withTimezone: true }),
    reason: text("reason").notNull(),
    status: adjustmentStatus("status").notNull().default("pending"),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    decisionNote: text("decision_note"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      "time_adjustments_new_interval_check",
      sql`${table.newEndedAt} IS NULL OR ${table.newEndedAt} > ${table.newStartedAt}`,
    ),
    index("time_adjustments_time_entry_status_idx").on(
      table.timeEntryId,
      table.status,
    ),
    index("time_adjustments_requested_by_created_at_idx").on(
      table.requestedBy,
      table.createdAt,
    ),
    uniqueIndex("time_adjustments_pending_entry_idx")
      .on(table.timeEntryId)
      .where(sql`${table.status} = 'pending'`),
  ],
);
