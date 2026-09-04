CREATE TABLE "supplier_invitations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"rfq_id" uuid NOT NULL,
	"supplier_email" text NOT NULL,
	"token" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"viewed_at" timestamp with time zone,
	"expires_at" timestamp with time zone NOT NULL,
	"invited_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "supplier_invitations_token_unique" UNIQUE("token"),
	CONSTRAINT "supplier_invitations_status_valid" CHECK ("supplier_invitations"."status" IN ('pending','viewed','submitted','revoked'))
);
--> statement-breakpoint
ALTER TABLE "supplier_invitations" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "supplier_invitations" ADD CONSTRAINT "supplier_invitations_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_invitations" ADD CONSTRAINT "supplier_invitations_rfq_id_procurement_rfqs_id_fk" FOREIGN KEY ("rfq_id") REFERENCES "public"."procurement_rfqs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "supplier_invitations_rfq_idx" ON "supplier_invitations" USING btree ("rfq_id");--> statement-breakpoint
CREATE INDEX "supplier_invitations_token_idx" ON "supplier_invitations" USING btree ("token");--> statement-breakpoint
CREATE UNIQUE INDEX "supplier_invitations_rfq_email_unique" ON "supplier_invitations" USING btree ("rfq_id","supplier_email");--> statement-breakpoint
CREATE POLICY "supplierInvitations_isolation" ON "supplier_invitations" AS PERMISSIVE FOR ALL TO "authenticated" USING ((select auth_user_id from "organization_members" where organization_id = "supplier_invitations"."organization_id" and auth_user_id = auth.user_id()) is not null);--> statement-breakpoint
ALTER POLICY "supplierQuotes_isolation" ON "supplier_quotes" TO authenticated USING ((select auth_user_id from "organization_members" where organization_id = "supplier_quotes"."organization_id" and auth_user_id = auth.user_id()) is not null OR supplier_id = auth.user_id());