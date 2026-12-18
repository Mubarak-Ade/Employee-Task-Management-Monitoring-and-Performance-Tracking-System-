CREATE TYPE "public"."assignment_status" AS ENUM('assigned', 'in_progress', 'paused', 'submitted', 'completed', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."assignment_type" AS ENUM('shared', 'individual');--> statement-breakpoint
CREATE TYPE "public"."responsibility_mode" AS ENUM('shared', 'individual', 'mixed');--> statement-breakpoint
CREATE TYPE "public"."task_priority" AS ENUM('low', 'medium', 'high', 'critical');--> statement-breakpoint
CREATE TYPE "public"."task_status" AS ENUM('active', 'completed', 'cancelled');