CREATE TABLE "support_tickets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"auth_user_id" text NOT NULL,
	"email" text NOT NULL,
	"subject" text NOT NULL,
	"message" text NOT NULL,
	"error_reference" text,
	"status" text DEFAULT 'open' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "support_tickets_subject_length" CHECK (length("support_tickets"."subject") BETWEEN 3 AND 160),
	CONSTRAINT "support_tickets_message_length" CHECK (length("support_tickets"."message") BETWEEN 10 AND 4000),
	CONSTRAINT "support_tickets_status_valid" CHECK ("support_tickets"."status" IN ('open','in-progress','resolved'))
);
--> statement-breakpoint
ALTER TABLE "support_tickets" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "team_invitations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"email" text NOT NULL,
	"role" text NOT NULL,
	"token_hash" text NOT NULL,
	"invited_by" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"sent_at" timestamp with time zone,
	"accepted_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "team_invitations_role_valid" CHECK ("team_invitations"."role" IN ('admin','member','viewer')),
	CONSTRAINT "team_invitations_status_valid" CHECK ("team_invitations"."status" IN ('pending','accepted','revoked')),
	CONSTRAINT "team_invitations_email_valid" CHECK ("team_invitations"."email"=lower("team_invitations"."email"))
);
--> statement-breakpoint
ALTER TABLE "team_invitations" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "plan_email_outbox" DROP CONSTRAINT "plan_email_outbox_kind_valid";--> statement-breakpoint
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_invitations" ADD CONSTRAINT "team_invitations_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "support_tickets_org_idx" ON "support_tickets" USING btree ("organization_id","created_at");--> statement-breakpoint
CREATE INDEX "support_tickets_status_idx" ON "support_tickets" USING btree ("status","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "team_invitations_token_unique" ON "team_invitations" USING btree ("token_hash");--> statement-breakpoint
CREATE UNIQUE INDEX "team_invitations_pending_unique" ON "team_invitations" USING btree ("organization_id","email") WHERE "team_invitations"."status"='pending';--> statement-breakpoint
CREATE INDEX "team_invitations_org_idx" ON "team_invitations" USING btree ("organization_id","created_at");--> statement-breakpoint
ALTER TABLE "plan_email_outbox" ADD CONSTRAINT "plan_email_outbox_kind_valid" CHECK ("plan_email_outbox"."kind" IN ('upgrade-request','plan-confirmed','request-declined','plan-renewal','plan-expired','support-request','support-confirmed'));--> statement-breakpoint
CREATE POLICY "support_tickets_read" ON "support_tickets" AS PERMISSIVE FOR SELECT TO "authenticated" USING (stimapulse_private.is_org_member("support_tickets"."organization_id", false) AND "support_tickets"."auth_user_id"=auth.user_id());--> statement-breakpoint
CREATE POLICY "team_invitations_read" ON "team_invitations" AS PERMISSIVE FOR SELECT TO "authenticated" USING (stimapulse_private.is_org_member("team_invitations"."organization_id", false) AND EXISTS (SELECT 1 FROM organization_members m WHERE m.organization_id="team_invitations"."organization_id" AND m.auth_user_id=auth.user_id() AND m.role IN ('owner','admin')));