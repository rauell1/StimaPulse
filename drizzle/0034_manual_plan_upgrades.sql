CREATE TABLE "manual_plan_payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"request_id" uuid,
	"payment_reference" text NOT NULL,
	"amount_minor" text NOT NULL,
	"currency" text NOT NULL,
	"plan_tier" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"confirmed_by" text NOT NULL,
	"confirmed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "manual_plan_payments_amount_valid" CHECK ("manual_plan_payments"."amount_minor" ~ '^[1-9][0-9]{0,14}$'),
	CONSTRAINT "manual_plan_payments_currency_valid" CHECK ("manual_plan_payments"."currency" IN ('KES','USD','EUR','GBP','UGX','TZS','RWF')),
	CONSTRAINT "manual_plan_payments_plan_valid" CHECK ("manual_plan_payments"."plan_tier" IN ('pro','enterprise'))
);
--> statement-breakpoint
ALTER TABLE "manual_plan_payments" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "plan_email_outbox" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"request_id" uuid,
	"event_id" uuid NOT NULL,
	"recipient" text NOT NULL,
	"recipient_user_id" text,
	"kind" text NOT NULL,
	"payload" jsonb NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"attempt_id" uuid,
	"lease_until" timestamp with time zone,
	"next_attempt_at" timestamp with time zone DEFAULT now() NOT NULL,
	"sent_at" timestamp with time zone,
	"provider_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "plan_email_outbox_kind_valid" CHECK ("plan_email_outbox"."kind" IN ('upgrade-request','plan-confirmed','request-declined')),
	CONSTRAINT "plan_email_outbox_status_valid" CHECK ("plan_email_outbox"."status" IN ('pending','processing','sent','failed')),
	CONSTRAINT "plan_email_outbox_attempts_valid" CHECK ("plan_email_outbox"."attempts" BETWEEN 0 AND 5)
);
--> statement-breakpoint
ALTER TABLE "plan_email_outbox" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "plan_upgrade_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"requested_by" text NOT NULL,
	"requester_email" text NOT NULL,
	"requested_plan" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"reviewed_by" text,
	"reviewed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "plan_upgrade_requests_plan_valid" CHECK ("plan_upgrade_requests"."requested_plan" IN ('pro','enterprise')),
	CONSTRAINT "plan_upgrade_requests_status_valid" CHECK ("plan_upgrade_requests"."status" IN ('pending','approved','declined','cancelled'))
);
--> statement-breakpoint
ALTER TABLE "plan_upgrade_requests" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "manual_plan_payments" ADD CONSTRAINT "manual_plan_payments_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "manual_plan_payments" ADD CONSTRAINT "manual_plan_payments_request_id_plan_upgrade_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."plan_upgrade_requests"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_email_outbox" ADD CONSTRAINT "plan_email_outbox_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_email_outbox" ADD CONSTRAINT "plan_email_outbox_request_id_plan_upgrade_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."plan_upgrade_requests"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_upgrade_requests" ADD CONSTRAINT "plan_upgrade_requests_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "manual_plan_payments_reference_unique" ON "manual_plan_payments" USING btree ("payment_reference");--> statement-breakpoint
CREATE UNIQUE INDEX "manual_plan_payments_request_unique" ON "manual_plan_payments" USING btree ("request_id");--> statement-breakpoint
CREATE INDEX "manual_plan_payments_org_idx" ON "manual_plan_payments" USING btree ("organization_id","confirmed_at");--> statement-breakpoint
CREATE UNIQUE INDEX "plan_email_outbox_event_recipient_unique" ON "plan_email_outbox" USING btree ("event_id","recipient");--> statement-breakpoint
CREATE INDEX "plan_email_outbox_due_idx" ON "plan_email_outbox" USING btree ("status","next_attempt_at");--> statement-breakpoint
CREATE UNIQUE INDEX "plan_upgrade_requests_one_pending" ON "plan_upgrade_requests" USING btree ("organization_id") WHERE "plan_upgrade_requests"."status" = 'pending';--> statement-breakpoint
CREATE INDEX "plan_upgrade_requests_org_idx" ON "plan_upgrade_requests" USING btree ("organization_id","created_at");--> statement-breakpoint
CREATE POLICY "manual_plan_payments_read" ON "manual_plan_payments" AS PERMISSIVE FOR SELECT TO "authenticated" USING (stimapulse_private.is_org_member("manual_plan_payments"."organization_id", false));--> statement-breakpoint
CREATE POLICY "plan_upgrade_requests_read" ON "plan_upgrade_requests" AS PERMISSIVE FOR SELECT TO "authenticated" USING (stimapulse_private.is_org_member("plan_upgrade_requests"."organization_id", false));
--> statement-breakpoint
UPDATE organizations SET plan_tier='pro',updated_at=now() WHERE plan_tier='premium';
--> statement-breakpoint
-- Preserve already consumed server calculations when introducing monthly limits.
INSERT INTO usage_counters (organization_id,resource,"window",used)
SELECT s.organization_id,'plan-run',to_char(r.created_at AT TIME ZONE 'UTC','YYYY-MM') || '-01',count(*)::integer
FROM calculation_runs r JOIN scenarios c ON c.id=r.scenario_id JOIN sites s ON s.id=c.site_id
WHERE r.authority='authoritative' AND r.created_at>=date_trunc('month',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'
GROUP BY s.organization_id,to_char(r.created_at AT TIME ZONE 'UTC','YYYY-MM')
ON CONFLICT (organization_id,resource,"window") DO UPDATE SET used=greatest(usage_counters.used,excluded.used);
