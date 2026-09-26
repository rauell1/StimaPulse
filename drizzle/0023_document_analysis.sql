ALTER TABLE "uploaded_assets" ADD COLUMN "analysis_status" text DEFAULT 'idle' NOT NULL;--> statement-breakpoint
ALTER TABLE "uploaded_assets" ADD COLUMN "analysis_result" jsonb;--> statement-breakpoint
ALTER TABLE "uploaded_assets" ADD COLUMN "analysis_error" text;--> statement-breakpoint
ALTER TABLE "uploaded_assets" ADD COLUMN "analysis_started_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "uploaded_assets" ADD COLUMN "analysis_attempt_id" uuid;