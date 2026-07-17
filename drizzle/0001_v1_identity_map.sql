CREATE TABLE "v1_identity_map" (
	"v1_user_id" uuid PRIMARY KEY NOT NULL,
	"normalized_email" text NOT NULL,
	"v1_email_verified" boolean NOT NULL,
	"imported_organization_id" uuid NOT NULL,
	"claim_status" text DEFAULT 'unclaimed' NOT NULL,
	"claimed_by_auth_user_id" text,
	"claimed_at" timestamp with time zone,
	"imported_at" timestamp with time zone DEFAULT now() NOT NULL,
	"source_snapshot" text NOT NULL,
	CONSTRAINT "v1_identity_map_claim_status_valid" CHECK ("v1_identity_map"."claim_status" IN ('unclaimed','claimed','quarantined'))
);
--> statement-breakpoint
ALTER TABLE "v1_identity_map" ADD CONSTRAINT "v1_identity_map_imported_organization_id_organizations_id_fk" FOREIGN KEY ("imported_organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "v1_identity_map_email_idx" ON "v1_identity_map" USING btree ("normalized_email");