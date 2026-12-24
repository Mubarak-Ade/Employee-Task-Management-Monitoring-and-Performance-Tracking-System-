import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "../identity/users.js";

export const performanceEvaluations = pgTable(
  "performance_evaluations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    employeeId: uuid("employee_id")
      .notNull()
      .references(() => users.id),
    evaluatorId: uuid("evaluator_id")
      .notNull()
      .references(() => users.id),
    periodStart: date("period_start", { mode: "string" }).notNull(),
    periodEnd: date("period_end", { mode: "string" }).notNull(),
    workQuality: smallint("work_quality").notNull(),
    reliability: smallint("reliability").notNull(),
    communication: smallint("communication").notNull(),
    initiative: smallint("initiative").notNull(),
    comments: text("comments"),
    ownerIntervention: boolean("owner_intervention").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      "performance_evaluations_period_check",
      sql`${table.periodStart} <= ${table.periodEnd}`,
    ),
    check(
      "performance_evaluations_work_quality_check",
      sql`${table.workQuality} >= 1 AND ${table.workQuality} <= 5`,
    ),
    check(
      "performance_evaluations_reliability_check",
      sql`${table.reliability} >= 1 AND ${table.reliability} <= 5`,
    ),
    check(
      "performance_evaluations_communication_check",
      sql`${table.communication} >= 1 AND ${table.communication} <= 5`,
    ),
    check(
      "performance_evaluations_initiative_check",
      sql`${table.initiative} >= 1 AND ${table.initiative} <= 5`,
    ),
    uniqueIndex("performance_evaluations_employee_evaluator_period_idx").on(
      table.employeeId,
      table.evaluatorId,
      table.periodStart,
      table.periodEnd,
    ),
    index("performance_evaluations_employee_period_idx").on(
      table.employeeId,
      table.periodStart,
    ),
  ],
);
