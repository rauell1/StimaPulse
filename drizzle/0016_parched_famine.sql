CREATE TABLE "contact_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"organization_name" text,
	"role" text,
	"project_location" text,
	"project_type" text,
	"project_stage" text,
	"main_decision" text,
	"has_rfq" text,
	"preferred_follow_up" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
