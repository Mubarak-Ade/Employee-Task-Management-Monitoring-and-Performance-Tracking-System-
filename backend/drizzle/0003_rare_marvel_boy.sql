CREATE TABLE "tasks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" varchar(200) NOT NULL,
	"description" text,
	"created_by" uuid,
	"priority" "task_priority" NOT NULL,
	"status" "task_status" NOT NULL,
	"responsibility_mode" "responsibility_mode" NOT NULL,
	"original_deadline" timestamp with time zone DEFAULT now() NOT NULL,
	"current_deadline" timestamp with time zone DEFAULT now() NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"cancelled_at" timestamp with time zone DEFAULT now() NOT NULL,
	"cancellation_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "task_assignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"task_id" uuid,
	"employee_id" uuid,
	"assigned_by" uuid,
	"responsibility_title" varchar(200),
	"responsibility_description" text,
	"assignment_type" "assignment_type" NOT NULL,
	"status" "assignment_status" NOT NULL,
	"assigned_at" timestamp with time zone DEFAULT now() NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "task_assignments" ADD CONSTRAINT "task_assignments_task_id_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."tasks"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_assignments" ADD CONSTRAINT "task_assignments_employee_id_users_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_assignments" ADD CONSTRAINT "task_assignments_assigned_by_users_id_fk" FOREIGN KEY ("assigned_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "created_by_status_idx" ON "tasks" USING btree ("created_by","status");--> statement-breakpoint
CREATE INDEX "current_deadline" ON "tasks" USING btree ("current_deadline");--> statement-breakpoint
CREATE INDEX "employee_id_status_idx" ON "task_assignments" USING btree ("employee_id","status");--> statement-breakpoint
CREATE INDEX "task_id_employee_id" ON "task_assignments" USING btree ("task_id","employee_id");