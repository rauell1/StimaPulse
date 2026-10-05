CREATE TABLE "consent_receipts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"auth_user_id" text NOT NULL,
	"policy_version" text NOT NULL,
	"categories" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "consent_receipts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "erasure_requests" (
	"auth_user_id" text PRIMARY KEY NOT NULL,
	"email" text,
	"lease_until" timestamp with time zone,
	"attempt_id" uuid,
	"phase" text DEFAULT 'requested' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "erasure_requests" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "job_outbox" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"entity_id" uuid NOT NULL,
	"state" text DEFAULT 'pending' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"dispatch_attempts" integer DEFAULT 0 NOT NULL,
	"attempt_id" uuid,
	"lease_until" timestamp with time zone,
	"dispatch_lease_until" timestamp with time zone,
	"next_attempt_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "job_outbox_state_valid" CHECK ("job_outbox"."state" IN ('pending','dispatched','running','succeeded','failed'))
);
--> statement-breakpoint
ALTER TABLE "job_outbox" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "usage_counters" (
	"organization_id" uuid NOT NULL,
	"resource" text NOT NULL,
	"window" text NOT NULL,
	"used" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "usage_counters_nonnegative" CHECK ("usage_counters"."used" >= 0)
);
--> statement-breakpoint
ALTER TABLE "usage_counters" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "usage_reservations" (
	"id" uuid PRIMARY KEY NOT NULL,
	"organization_id" uuid NOT NULL,
	"resource" text NOT NULL,
	"window" text NOT NULL,
	"units" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "usage_reservations_units_positive" CHECK ("usage_reservations"."units" > 0)
);
--> statement-breakpoint
ALTER TABLE "usage_reservations" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "job_outbox" ADD CONSTRAINT "job_outbox_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usage_counters" ADD CONSTRAINT "usage_counters_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usage_reservations" ADD CONSTRAINT "usage_reservations_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "consent_receipts_user_idx" ON "consent_receipts" USING btree ("auth_user_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "job_outbox_operation_unique" ON "job_outbox" USING btree ("kind","entity_id");--> statement-breakpoint
CREATE INDEX "job_outbox_due_idx" ON "job_outbox" USING btree ("state","next_attempt_at");--> statement-breakpoint
CREATE UNIQUE INDEX "usage_counters_window_unique" ON "usage_counters" USING btree ("organization_id","resource","window");--> statement-breakpoint
CREATE INDEX "usage_reservations_window_idx" ON "usage_reservations" USING btree ("organization_id","resource","window");--> statement-breakpoint
CREATE UNIQUE INDEX "tariff_profiles_org_version_unique" ON "tariff_profiles" USING btree ("organization_id","name","version");--> statement-breakpoint
CREATE OR REPLACE FUNCTION stimapulse_private.is_org_member(org_id uuid, write_access boolean DEFAULT false)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
 SELECT EXISTS (
  SELECT 1 FROM public.organization_members m JOIN public.organizations o ON o.id=m.organization_id
  WHERE m.organization_id=org_id AND m.auth_user_id=auth.user_id() AND o.deleted_at IS NULL
  AND (NOT write_access OR m.role IN ('owner','admin','member'))
  AND NOT EXISTS (SELECT 1 FROM public.erasure_requests e WHERE e.auth_user_id=m.auth_user_id)
 )
$$;
--> statement-breakpoint
INSERT INTO job_outbox (kind,entity_id,organization_id)
SELECT 'authoritative-run',r.id,s.organization_id FROM calculation_runs r JOIN scenarios c ON c.id=r.scenario_id JOIN sites s ON s.id=c.site_id JOIN organizations o ON o.id=s.organization_id
WHERE r.authority='authoritative' AND r.status IN ('queued','running') AND o.deleted_at IS NULL ON CONFLICT(kind,entity_id) DO NOTHING;
--> statement-breakpoint
INSERT INTO job_outbox (kind,entity_id,organization_id)
SELECT 'optimization-study',id,organization_id FROM optimization_studies WHERE status IN ('queued','running') ON CONFLICT(kind,entity_id) DO NOTHING;
--> statement-breakpoint
INSERT INTO usage_counters (organization_id,resource,"window",used)
SELECT s.organization_id,'authoritative-run',to_char(r.created_at AT TIME ZONE 'UTC','YYYY-MM-DD'),count(*)::int
FROM calculation_runs r JOIN scenarios c ON c.id=r.scenario_id JOIN sites s ON s.id=c.site_id
WHERE r.authority='authoritative' AND r.created_at>=(date_trunc('day',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC')
GROUP BY s.organization_id,to_char(r.created_at AT TIME ZONE 'UTC','YYYY-MM-DD') ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO usage_counters (organization_id,resource,"window",used)
SELECT organization_id,'optimization-study',to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD'),count(*)::int FROM optimization_studies
WHERE created_at>=(date_trunc('day',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC')
GROUP BY organization_id,to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD') ON CONFLICT DO NOTHING;
