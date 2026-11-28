CREATE TABLE "background_job_run" (
	"name" text PRIMARY KEY NOT NULL,
	"last_started_at" timestamp with time zone NOT NULL,
	"last_finished_at" timestamp with time zone NOT NULL,
	"last_duration_ms" integer NOT NULL,
	"last_ok" boolean NOT NULL,
	"last_succeeded_at" timestamp with time zone,
	"last_failed_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "session" ADD COLUMN "login_method" text;--> statement-breakpoint
ALTER TABLE "session" ADD COLUMN "login_email" text;--> statement-breakpoint
ALTER TABLE "usage_interval" ADD COLUMN "net_hourly_millicents" integer;--> statement-breakpoint
ALTER TABLE "usage_interval" ADD COLUMN "net_monthly_cents" integer;--> statement-breakpoint
CREATE INDEX "deployment_status_finished_idx" ON "deployment" USING btree ("status","finished_at");--> statement-breakpoint
CREATE INDEX "audit_event_created_idx" ON "audit_event" USING btree ("created_at" DESC NULLS LAST,"id" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "audit_event_actor_created_idx" ON "audit_event" USING btree ("actor_type","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "usage_interval_ended_idx" ON "usage_interval" USING btree ("ended_at");