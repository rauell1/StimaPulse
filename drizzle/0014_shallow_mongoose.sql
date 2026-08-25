CREATE TABLE "mpesa_auth_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"access_token" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"environment" text DEFAULT 'sandbox' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mpesa_b2c_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conversation_id" text,
	"originator_conversation_id" text,
	"amount" text NOT NULL,
	"phone_number" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"error_code" text,
	"error_message" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mpesa_b2c_requests_conversation_id_unique" UNIQUE("conversation_id"),
	CONSTRAINT "mpesa_b2c_requests_originator_conversation_id_unique" UNIQUE("originator_conversation_id"),
	CONSTRAINT "mpesa_b2c_requests_status_valid" CHECK ("mpesa_b2c_requests"."status" IN ('pending', 'completed', 'failed'))
);
--> statement-breakpoint
CREATE TABLE "mpesa_c2b_transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"trans_id" text NOT NULL,
	"trans_amount" text NOT NULL,
	"bill_ref_number" text NOT NULL,
	"msisdn" text NOT NULL,
	"first_name" text,
	"status" text DEFAULT 'completed' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mpesa_c2b_transactions_trans_id_unique" UNIQUE("trans_id")
);
--> statement-breakpoint
ALTER TABLE "mpesa_c2b_transactions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "mpesa_c2b_transactions" ADD CONSTRAINT "mpesa_c2b_transactions_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "mpesa_b2c_requests_status_idx" ON "mpesa_b2c_requests" USING btree ("status");--> statement-breakpoint
CREATE INDEX "mpesa_c2b_transactions_org_idx" ON "mpesa_c2b_transactions" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "mpesa_c2b_transactions_trans_idx" ON "mpesa_c2b_transactions" USING btree ("trans_id");--> statement-breakpoint
CREATE POLICY "mpesa_c2b_transactions_read_access" ON "mpesa_c2b_transactions" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((select auth_user_id from "organization_members" where organization_id = "mpesa_c2b_transactions"."organization_id" and auth_user_id = auth.user_id()) is not null);