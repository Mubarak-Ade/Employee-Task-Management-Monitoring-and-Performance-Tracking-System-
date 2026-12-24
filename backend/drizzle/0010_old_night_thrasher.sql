CREATE TYPE "public"."account_token_type" AS ENUM('invitation', 'password_reset');--> statement-breakpoint
CREATE TABLE "account_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"type" "account_token_type" NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "account_tokens_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "password_hash" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "email_deliveries" ALTER COLUMN "notification_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "email_deliveries" ADD COLUMN "subject" varchar(200);--> statement-breakpoint
ALTER TABLE "email_deliveries" ADD COLUMN "message" text;--> statement-breakpoint
UPDATE "email_deliveries" AS "delivery"
SET "subject" = "notification"."title",
	"message" = "notification"."message"
FROM "notifications" AS "notification"
WHERE "delivery"."notification_id" = "notification"."id";--> statement-breakpoint
UPDATE "email_deliveries"
SET "subject" = COALESCE("subject", 'Notification'),
	"message" = COALESCE("message", '')
WHERE "subject" IS NULL OR "message" IS NULL;--> statement-breakpoint
ALTER TABLE "email_deliveries" ALTER COLUMN "subject" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "email_deliveries" ALTER COLUMN "message" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "account_tokens" ADD CONSTRAINT "account_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "account_tokens" ADD CONSTRAINT "account_tokens_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "account_tokens_user_type_idx" ON "account_tokens" USING btree ("user_id","type");