ALTER TABLE "repos" ADD COLUMN "link_integration_id" integer;--> statement-breakpoint
ALTER TABLE "repos" ADD COLUMN "link_provider" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "repos" ADD COLUMN "link_path" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "repos" ADD COLUMN "link_project_id" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "repos" ADD COLUMN "link_url" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "repos" ADD COLUMN "link_web_url" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "repos" ADD COLUMN "link_synced_at" timestamp (3) with time zone;--> statement-breakpoint
ALTER TABLE "repos" ADD COLUMN "link_error" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "repos" ADD CONSTRAINT "repos_link_integration_id_integrations_id_fk" FOREIGN KEY ("link_integration_id") REFERENCES "public"."integrations"("id") ON DELETE set null ON UPDATE no action;