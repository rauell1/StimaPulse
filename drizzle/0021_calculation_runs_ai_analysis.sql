ALTER TABLE "calculation_runs" ADD COLUMN "ai_analysis" text;--> statement-breakpoint
ALTER TABLE "calculation_runs" ADD COLUMN "ai_analysis_model" text;--> statement-breakpoint
ALTER TABLE "calculation_runs" ADD COLUMN "ai_analyzed_at" timestamp with time zone;