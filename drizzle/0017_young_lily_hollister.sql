ALTER TABLE "organizations" ADD COLUMN "email_domain" text;--> statement-breakpoint
CREATE UNIQUE INDEX "organizations_email_domain_unique" ON "organizations" USING btree ("email_domain");