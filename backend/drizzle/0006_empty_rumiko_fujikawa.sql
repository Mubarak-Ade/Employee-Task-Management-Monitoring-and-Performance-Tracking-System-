CREATE TYPE "public"."adjustment_status" AS ENUM('pending', 'approved', 'rejected', 'withdrawn');--> statement-breakpoint
CREATE TYPE "public"."time_entry_source" AS ENUM('timer', 'manual');--> statement-breakpoint
CREATE TABLE "time_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"assignment_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"ended_at" timestamp with time zone,
	"source" time_entry_source NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "time_entries_ended_after_started_check" CHECK ("time_entries"."ended_at" IS NULL OR "time_entries"."ended_at" > "time_entries"."started_at"),
	CONSTRAINT "time_entries_manual_closed_check" CHECK ("time_entries"."source" <> 'manual' OR "time_entries"."ended_at" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "time_adjustments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"time_entry_id" uuid NOT NULL,
	"requested_by" uuid NOT NULL,
	"reviewed_by" uuid,
	"previous_started_at" timestamp with time zone NOT NULL,
	"previous_ended_at" timestamp with time zone,
	"new_started_at" timestamp with time zone NOT NULL,
	"new_ended_at" timestamp with time zone,
	"reason" text NOT NULL,
	"status" "adjustment_status" DEFAULT 'pending' NOT NULL,
	"reviewed_at" timestamp with time zone,
	"decision_note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "time_adjustments_new_interval_check" CHECK ("time_adjustments"."new_ended_at" IS NULL OR "time_adjustments"."new_ended_at" > "time_adjustments"."new_started_at")
);
--> statement-breakpoint
ALTER TABLE "task_assignments" ADD COLUMN "progress_percent" smallint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "time_entries" ADD CONSTRAINT "time_entries_assignment_id_task_assignments_id_fk" FOREIGN KEY ("assignment_id") REFERENCES "public"."task_assignments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "time_entries" ADD CONSTRAINT "time_entries_employee_id_users_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "time_adjustments" ADD CONSTRAINT "time_adjustments_time_entry_id_time_entries_id_fk" FOREIGN KEY ("time_entry_id") REFERENCES "public"."time_entries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "time_adjustments" ADD CONSTRAINT "time_adjustments_requested_by_users_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "time_adjustments" ADD CONSTRAINT "time_adjustments_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "time_entries_assignment_started_at_idx" ON "time_entries" USING btree ("assignment_id","started_at");--> statement-breakpoint
CREATE INDEX "time_entries_employee_started_at_idx" ON "time_entries" USING btree ("employee_id","started_at");--> statement-breakpoint
CREATE UNIQUE INDEX "time_entries_open_employee_idx" ON "time_entries" USING btree ("employee_id") WHERE "time_entries"."ended_at" IS NULL;--> statement-breakpoint
CREATE INDEX "time_adjustments_time_entry_status_idx" ON "time_adjustments" USING btree ("time_entry_id","status");--> statement-breakpoint
CREATE INDEX "time_adjustments_requested_by_created_at_idx" ON "time_adjustments" USING btree ("requested_by","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "time_adjustments_pending_entry_idx" ON "time_adjustments" USING btree ("time_entry_id") WHERE "time_adjustments"."status" = 'pending';--> statement-breakpoint
ALTER TABLE "task_assignments" ADD CONSTRAINT "task_assignments_progress_percent_check" CHECK ("task_assignments"."progress_percent" >= 0 AND "task_assignments"."progress_percent" <= 100);