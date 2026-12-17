ALTER TYPE "public"."user_role" RENAME VALUE 'owner' TO 'super_admin';--> statement-breakpoint
ALTER TYPE "public"."user_role" RENAME VALUE 'manager' TO 'supervisor';--> statement-breakpoint
ALTER TYPE "public"."user_role" RENAME VALUE 'employee' TO 'staff';
