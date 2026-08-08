ALTER TABLE "sites" ADD COLUMN "grid_enabled" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "sites" ADD COLUMN "solar_enabled" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "sites" ADD COLUMN "ev_charging_enabled" boolean DEFAULT true NOT NULL;