CREATE TABLE "performance_evaluations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_id" uuid NOT NULL,
	"evaluator_id" uuid NOT NULL,
	"period_start" date NOT NULL,
	"period_end" date NOT NULL,
	"work_quality" smallint NOT NULL,
	"reliability" smallint NOT NULL,
	"communication" smallint NOT NULL,
	"initiative" smallint NOT NULL,
	"comments" text,
	"owner_intervention" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "performance_evaluations_period_check" CHECK ("performance_evaluations"."period_start" <= "performance_evaluations"."period_end"),
	CONSTRAINT "performance_evaluations_work_quality_check" CHECK ("performance_evaluations"."work_quality" >= 1 AND "performance_evaluations"."work_quality" <= 5),
	CONSTRAINT "performance_evaluations_reliability_check" CHECK ("performance_evaluations"."reliability" >= 1 AND "performance_evaluations"."reliability" <= 5),
	CONSTRAINT "performance_evaluations_communication_check" CHECK ("performance_evaluations"."communication" >= 1 AND "performance_evaluations"."communication" <= 5),
	CONSTRAINT "performance_evaluations_initiative_check" CHECK ("performance_evaluations"."initiative" >= 1 AND "performance_evaluations"."initiative" <= 5)
);
--> statement-breakpoint
ALTER TABLE "performance_evaluations" ADD CONSTRAINT "performance_evaluations_employee_id_users_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "performance_evaluations" ADD CONSTRAINT "performance_evaluations_evaluator_id_users_id_fk" FOREIGN KEY ("evaluator_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "performance_evaluations_employee_evaluator_period_idx" ON "performance_evaluations" USING btree ("employee_id","evaluator_id","period_start","period_end");--> statement-breakpoint
CREATE INDEX "performance_evaluations_employee_period_idx" ON "performance_evaluations" USING btree ("employee_id","period_start");--> statement-breakpoint
CREATE INDEX "task_assignments_employee_assigned_at_idx" ON "task_assignments" USING btree ("employee_id","assigned_at");--> statement-breakpoint
CREATE INDEX "task_assignments_assigned_at_idx" ON "task_assignments" USING btree ("assigned_at");--> statement-breakpoint
CREATE INDEX "time_entries_started_at_idx" ON "time_entries" USING btree ("started_at");--> statement-breakpoint
CREATE INDEX "task_reports_submitted_at_idx" ON "task_reports" USING btree ("submitted_at");--> statement-breakpoint
CREATE INDEX "report_reviews_reviewed_at_idx" ON "report_reviews" USING btree ("reviewed_at");