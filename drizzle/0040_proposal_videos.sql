CREATE TABLE "proposal_videos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"calculation_run_id" uuid NOT NULL,
	"format" text NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	"template_version" text NOT NULL,
	"provider_render_id" text,
	"callback_token" text NOT NULL,
	"object_key" text,
	"error_message" text,
	"requested_by" text NOT NULL,
	"attempts" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	CONSTRAINT "proposal_videos_format_valid" CHECK ("proposal_videos"."format" IN ('landscape','vertical')),
	CONSTRAINT "proposal_videos_status_valid" CHECK ("proposal_videos"."status" IN ('queued','rendering','storing','ready','failed'))
);
--> statement-breakpoint
ALTER TABLE "proposal_videos" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "proposal_videos" ADD CONSTRAINT "proposal_videos_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proposal_videos" ADD CONSTRAINT "proposal_videos_calculation_run_id_calculation_runs_id_fk" FOREIGN KEY ("calculation_run_id") REFERENCES "public"."calculation_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "proposal_videos_run_format_unique" ON "proposal_videos" USING btree ("calculation_run_id","format");--> statement-breakpoint
CREATE UNIQUE INDEX "proposal_videos_callback_token_unique" ON "proposal_videos" USING btree ("callback_token");--> statement-breakpoint
CREATE INDEX "proposal_videos_org_created_idx" ON "proposal_videos" USING btree ("organization_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE POLICY "proposalVideos_read" ON "proposal_videos" AS PERMISSIVE FOR SELECT TO "authenticated" USING (stimapulse_private.is_org_member("proposal_videos"."organization_id", false));