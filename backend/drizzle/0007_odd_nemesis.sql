CREATE TYPE "public"."daily_report_status" AS ENUM('draft', 'submitted', 'approved', 'rejected', 'changes_requested');--> statement-breakpoint
CREATE TYPE "public"."review_decision" AS ENUM('approved', 'rejected', 'changes_requested');--> statement-breakpoint
CREATE TABLE "task_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"assignment_id" uuid NOT NULL,
	"submitted_by" uuid NOT NULL,
	"version" integer NOT NULL,
	"work_performed" text NOT NULL,
	"challenges" text,
	"accomplishments" text,
	"remarks" text,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "task_reports_version_check" CHECK ("task_reports"."version" > 0)
);
--> statement-breakpoint
CREATE TABLE "daily_report_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"daily_report_version_id" uuid NOT NULL,
	"assignment_id" uuid NOT NULL,
	"activity_summary" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "daily_report_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"daily_report_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"accomplishments" text DEFAULT '' NOT NULL,
	"challenges" text,
	"outstanding_activities" text,
	"remarks" text,
	"submitted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "daily_report_versions_version_check" CHECK ("daily_report_versions"."version" > 0)
);
--> statement-breakpoint
CREATE TABLE "daily_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_id" uuid NOT NULL,
	"report_date" date NOT NULL,
	"status" "daily_report_status" DEFAULT 'draft' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "report_reviews" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"task_report_id" uuid,
	"daily_report_version_id" uuid,
	"reviewer_id" uuid NOT NULL,
	"decision" "review_decision" NOT NULL,
	"feedback" text,
	"reviewed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "report_reviews_target_check" CHECK (("report_reviews"."task_report_id" IS NOT NULL AND "report_reviews"."daily_report_version_id" IS NULL) OR ("report_reviews"."task_report_id" IS NULL AND "report_reviews"."daily_report_version_id" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "attachments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"uploaded_by" uuid NOT NULL,
	"task_report_id" uuid,
	"daily_report_version_id" uuid,
	"file_name" varchar(255) NOT NULL,
	"storage_key" text NOT NULL,
	"mime_type" varchar(100) NOT NULL,
	"file_size" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "attachments_file_size_check" CHECK ("attachments"."file_size" > 0),
	CONSTRAINT "attachments_single_target_check" CHECK (NOT ("attachments"."task_report_id" IS NOT NULL AND "attachments"."daily_report_version_id" IS NOT NULL))
);
--> statement-breakpoint
ALTER TABLE "task_reports" ADD CONSTRAINT "task_reports_assignment_id_task_assignments_id_fk" FOREIGN KEY ("assignment_id") REFERENCES "public"."task_assignments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_reports" ADD CONSTRAINT "task_reports_submitted_by_users_id_fk" FOREIGN KEY ("submitted_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "daily_report_entries" ADD CONSTRAINT "daily_report_entries_daily_report_version_id_daily_report_versions_id_fk" FOREIGN KEY ("daily_report_version_id") REFERENCES "public"."daily_report_versions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "daily_report_entries" ADD CONSTRAINT "daily_report_entries_assignment_id_task_assignments_id_fk" FOREIGN KEY ("assignment_id") REFERENCES "public"."task_assignments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "daily_report_versions" ADD CONSTRAINT "daily_report_versions_daily_report_id_daily_reports_id_fk" FOREIGN KEY ("daily_report_id") REFERENCES "public"."daily_reports"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "daily_reports" ADD CONSTRAINT "daily_reports_employee_id_users_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_reviews" ADD CONSTRAINT "report_reviews_task_report_id_task_reports_id_fk" FOREIGN KEY ("task_report_id") REFERENCES "public"."task_reports"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_reviews" ADD CONSTRAINT "report_reviews_daily_report_version_id_daily_report_versions_id_fk" FOREIGN KEY ("daily_report_version_id") REFERENCES "public"."daily_report_versions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_reviews" ADD CONSTRAINT "report_reviews_reviewer_id_users_id_fk" FOREIGN KEY ("reviewer_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attachments" ADD CONSTRAINT "attachments_uploaded_by_users_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attachments" ADD CONSTRAINT "attachments_task_report_id_task_reports_id_fk" FOREIGN KEY ("task_report_id") REFERENCES "public"."task_reports"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attachments" ADD CONSTRAINT "attachments_daily_report_version_id_daily_report_versions_id_fk" FOREIGN KEY ("daily_report_version_id") REFERENCES "public"."daily_report_versions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "task_reports_assignment_version_idx" ON "task_reports" USING btree ("assignment_id","version");--> statement-breakpoint
CREATE INDEX "task_reports_assignment_submitted_at_idx" ON "task_reports" USING btree ("assignment_id","submitted_at");--> statement-breakpoint
CREATE INDEX "task_reports_submitted_by_idx" ON "task_reports" USING btree ("submitted_by");--> statement-breakpoint
CREATE UNIQUE INDEX "daily_report_entries_version_assignment_idx" ON "daily_report_entries" USING btree ("daily_report_version_id","assignment_id");--> statement-breakpoint
CREATE INDEX "daily_report_entries_assignment_id_idx" ON "daily_report_entries" USING btree ("assignment_id");--> statement-breakpoint
CREATE UNIQUE INDEX "daily_report_versions_report_version_idx" ON "daily_report_versions" USING btree ("daily_report_id","version");--> statement-breakpoint
CREATE UNIQUE INDEX "daily_report_versions_draft_idx" ON "daily_report_versions" USING btree ("daily_report_id") WHERE "daily_report_versions"."submitted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "daily_report_versions_report_submitted_at_idx" ON "daily_report_versions" USING btree ("daily_report_id","submitted_at");--> statement-breakpoint
CREATE UNIQUE INDEX "daily_reports_employee_date_unique_idx" ON "daily_reports" USING btree ("employee_id","report_date");--> statement-breakpoint
CREATE INDEX "daily_reports_employee_date_idx" ON "daily_reports" USING btree ("employee_id","report_date");--> statement-breakpoint
CREATE UNIQUE INDEX "report_reviews_task_report_idx" ON "report_reviews" USING btree ("task_report_id") WHERE "report_reviews"."task_report_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "report_reviews_daily_report_version_idx" ON "report_reviews" USING btree ("daily_report_version_id") WHERE "report_reviews"."daily_report_version_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "report_reviews_reviewer_reviewed_at_idx" ON "report_reviews" USING btree ("reviewer_id","reviewed_at");--> statement-breakpoint
CREATE UNIQUE INDEX "attachments_storage_key_idx" ON "attachments" USING btree ("storage_key");--> statement-breakpoint
CREATE INDEX "attachments_task_report_idx" ON "attachments" USING btree ("task_report_id");--> statement-breakpoint
CREATE INDEX "attachments_daily_report_version_idx" ON "attachments" USING btree ("daily_report_version_id");--> statement-breakpoint
CREATE INDEX "attachments_uploaded_by_idx" ON "attachments" USING btree ("uploaded_by");--> statement-breakpoint
CREATE INDEX "attachments_created_at_idx" ON "attachments" USING btree ("created_at");