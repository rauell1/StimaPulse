CREATE TABLE "email_subscribers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"auth_user_id" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"categories" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"source" text DEFAULT 'landing' NOT NULL,
	"unsubscribe_token" uuid DEFAULT gen_random_uuid() NOT NULL,
	"confirmed_at" timestamp with time zone,
	"unsubscribed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "email_subscribers_status_valid" CHECK ("email_subscribers"."status" IN ('pending','subscribed','unsubscribed')),
	CONSTRAINT "email_subscribers_source_valid" CHECK ("email_subscribers"."source" IN ('landing','account','import')),
	CONSTRAINT "email_subscribers_email_lowercase" CHECK ("email_subscribers"."email" = lower("email_subscribers"."email"))
);
--> statement-breakpoint
CREATE UNIQUE INDEX "email_subscribers_email_unique" ON "email_subscribers" USING btree ("email");--> statement-breakpoint
CREATE UNIQUE INDEX "email_subscribers_unsubscribe_token_unique" ON "email_subscribers" USING btree ("unsubscribe_token");--> statement-breakpoint
CREATE INDEX "email_subscribers_auth_user_idx" ON "email_subscribers" USING btree ("auth_user_id");