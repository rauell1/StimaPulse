CREATE TABLE "access_invitations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"kind" text NOT NULL,
	"token_hash" text,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	"sent_at" timestamp with time zone,
	"delivery_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "access_invitations_kind_valid" CHECK ("access_invitations"."kind" IN ('account','organization')),
	CONSTRAINT "access_invitations_email_lowercase" CHECK ("access_invitations"."email" = lower("access_invitations"."email"))
);
--> statement-breakpoint
ALTER TABLE "access_invitations" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE UNIQUE INDEX "access_invitations_email_unique" ON "access_invitations" USING btree ("email");--> statement-breakpoint
CREATE UNIQUE INDEX "access_invitations_token_unique" ON "access_invitations" USING btree ("token_hash");