ALTER TABLE "task_assignments" DROP CONSTRAINT "task_assignments_task_id_tasks_id_fk";
--> statement-breakpoint
DROP INDEX "created_by_status_idx";--> statement-breakpoint
DROP INDEX "current_deadline";--> statement-breakpoint
DROP INDEX "employee_id_status_idx";--> statement-breakpoint
DROP INDEX "task_id_employee_id";--> statement-breakpoint
ALTER TABLE "tasks" ALTER COLUMN "description" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "tasks" ALTER COLUMN "created_by" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "tasks" ALTER COLUMN "status" SET DEFAULT 'active';--> statement-breakpoint
ALTER TABLE "tasks" ALTER COLUMN "original_deadline" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "tasks" ALTER COLUMN "current_deadline" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "tasks" ALTER COLUMN "started_at" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "tasks" ALTER COLUMN "started_at" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "tasks" ALTER COLUMN "completed_at" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "tasks" ALTER COLUMN "completed_at" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "tasks" ALTER COLUMN "cancelled_at" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "tasks" ALTER COLUMN "cancelled_at" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "task_assignments" ALTER COLUMN "task_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "task_assignments" ALTER COLUMN "employee_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "task_assignments" ALTER COLUMN "assigned_by" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "task_assignments" ALTER COLUMN "status" SET DEFAULT 'assigned';--> statement-breakpoint
ALTER TABLE "task_assignments" ALTER COLUMN "started_at" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "task_assignments" ALTER COLUMN "started_at" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "task_assignments" ALTER COLUMN "completed_at" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "task_assignments" ALTER COLUMN "completed_at" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "client_reference" varchar(100);--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "shipment_reference" varchar(100);--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "container_number" varchar(50);--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "warehouse_reference" varchar(100);--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_assignments" ADD CONSTRAINT "task_assignments_task_id_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."tasks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "tasks_created_by_status_idx" ON "tasks" USING btree ("created_by","status");--> statement-breakpoint
CREATE INDEX "tasks_current_deadline_idx" ON "tasks" USING btree ("current_deadline");--> statement-breakpoint
CREATE INDEX "task_assignments_employee_status_idx" ON "task_assignments" USING btree ("employee_id","status");--> statement-breakpoint
CREATE INDEX "task_assignments_task_employee_idx" ON "task_assignments" USING btree ("task_id","employee_id");--> statement-breakpoint
CREATE UNIQUE INDEX "task_assignments_active_employee_idx" ON "task_assignments" USING btree ("task_id","employee_id") WHERE "task_assignments"."status" in ('assigned', 'in_progress', 'paused', 'submitted');