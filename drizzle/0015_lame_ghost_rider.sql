CREATE TABLE "stripe_transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"checkout_session_id" text NOT NULL,
	"amount" text NOT NULL,
	"currency" text DEFAULT 'usd' NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"stripe_payment_intent_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stripe_transactions_checkout_session_id_unique" UNIQUE("checkout_session_id"),
	CONSTRAINT "stripe_transactions_status_valid" CHECK ("stripe_transactions"."status" IN ('pending', 'completed', 'failed'))
);
--> statement-breakpoint
ALTER TABLE "stripe_transactions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "stripe_transactions" ADD CONSTRAINT "stripe_transactions_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "stripe_transactions_org_idx" ON "stripe_transactions" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "stripe_transactions_session_idx" ON "stripe_transactions" USING btree ("checkout_session_id");--> statement-breakpoint
CREATE POLICY "stripe_transactions_read_access" ON "stripe_transactions" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((select auth_user_id from "organization_members" where organization_id = "stripe_transactions"."organization_id" and auth_user_id = auth.user_id()) is not null);