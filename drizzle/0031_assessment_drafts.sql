CREATE TABLE "assessment_drafts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"auth_user_id" text NOT NULL,
	"draft_key" text NOT NULL,
	"value" jsonb,
	"revision" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "assessment_drafts_revision_positive" CHECK ("assessment_drafts"."revision" > 0),
	CONSTRAINT "assessment_drafts_size_bounded" CHECK (octet_length("assessment_drafts"."value"::text) <= 524288)
);
--> statement-breakpoint
ALTER TABLE "assessment_drafts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "assessment_drafts" ADD CONSTRAINT "assessment_drafts_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "assessment_drafts_owner_key" ON "assessment_drafts" USING btree ("organization_id","auth_user_id","draft_key");