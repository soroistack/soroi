CREATE SCHEMA "status";
--> statement-breakpoint
CREATE TABLE "status"."incident" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"impact" text NOT NULL,
	"status" text NOT NULL,
	"starts_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ends_at" timestamp with time zone,
	"resolved_at" timestamp with time zone,
	"postmortem" text,
	"postmortem_at" timestamp with time zone,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "status"."incident_monitor" (
	"incident_id" uuid NOT NULL,
	"monitor_id" uuid NOT NULL,
	CONSTRAINT "incident_monitor_incident_id_monitor_id_pk" PRIMARY KEY("incident_id","monitor_id")
);
--> statement-breakpoint
CREATE TABLE "status"."incident_update" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"incident_id" uuid NOT NULL,
	"status" text NOT NULL,
	"body" text NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "status"."check" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"monitor_id" uuid NOT NULL,
	"checked_at" timestamp with time zone DEFAULT now() NOT NULL,
	"result" text NOT NULL,
	"state" text NOT NULL,
	"status_code" integer,
	"response_ms" integer,
	"error" text
);
--> statement-breakpoint
CREATE TABLE "status"."monitor" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"name" text NOT NULL,
	"url" text NOT NULL,
	"interval_seconds" integer DEFAULT 180 NOT NULL,
	"expected_status" integer,
	"keyword" text,
	"slow_ms" integer DEFAULT 2000 NOT NULL,
	"paused" boolean DEFAULT false NOT NULL,
	"state" text DEFAULT 'unknown' NOT NULL,
	"state_since" timestamp with time zone DEFAULT now() NOT NULL,
	"fail_streak" integer DEFAULT 0 NOT NULL,
	"last_error" text,
	"last_checked_at" timestamp with time zone,
	"next_check_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "status"."monitor_day" (
	"monitor_id" uuid NOT NULL,
	"day" date NOT NULL,
	"checks" integer DEFAULT 0 NOT NULL,
	"down" integer DEFAULT 0 NOT NULL,
	"degraded" integer DEFAULT 0 NOT NULL,
	"maintenance" integer DEFAULT 0 NOT NULL,
	"response_ms_total" bigint DEFAULT 0 NOT NULL,
	"responses" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "monitor_day_monitor_id_day_pk" PRIMARY KEY("monitor_id","day")
);
--> statement-breakpoint
CREATE TABLE "status"."page" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"title" text NOT NULL,
	"slug" text NOT NULL,
	"published" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "status"."page_monitor" (
	"page_id" uuid NOT NULL,
	"monitor_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"label" text,
	CONSTRAINT "page_monitor_page_id_monitor_id_pk" PRIMARY KEY("page_id","monitor_id")
);
--> statement-breakpoint
ALTER TABLE "status"."incident_monitor" ADD CONSTRAINT "incident_monitor_incident_id_incident_id_fk" FOREIGN KEY ("incident_id") REFERENCES "status"."incident"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "status"."incident_monitor" ADD CONSTRAINT "incident_monitor_monitor_id_monitor_id_fk" FOREIGN KEY ("monitor_id") REFERENCES "status"."monitor"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "status"."incident_update" ADD CONSTRAINT "incident_update_incident_id_incident_id_fk" FOREIGN KEY ("incident_id") REFERENCES "status"."incident"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "status"."check" ADD CONSTRAINT "check_monitor_id_monitor_id_fk" FOREIGN KEY ("monitor_id") REFERENCES "status"."monitor"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "status"."monitor_day" ADD CONSTRAINT "monitor_day_monitor_id_monitor_id_fk" FOREIGN KEY ("monitor_id") REFERENCES "status"."monitor"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "status"."page_monitor" ADD CONSTRAINT "page_monitor_page_id_page_id_fk" FOREIGN KEY ("page_id") REFERENCES "status"."page"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "status"."page_monitor" ADD CONSTRAINT "page_monitor_monitor_id_monitor_id_fk" FOREIGN KEY ("monitor_id") REFERENCES "status"."monitor"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "incident_workspace_id_starts_at_index" ON "status"."incident" USING btree ("workspace_id","starts_at");--> statement-breakpoint
CREATE INDEX "incident_monitor_monitor_id_index" ON "status"."incident_monitor" USING btree ("monitor_id");--> statement-breakpoint
CREATE INDEX "incident_update_incident_id_created_at_index" ON "status"."incident_update" USING btree ("incident_id","created_at");--> statement-breakpoint
CREATE INDEX "check_monitor_id_checked_at_index" ON "status"."check" USING btree ("monitor_id","checked_at");--> statement-breakpoint
CREATE INDEX "monitor_workspace_id_index" ON "status"."monitor" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "monitor_due" ON "status"."monitor" USING btree ("next_check_at") WHERE not "status"."monitor"."paused";--> statement-breakpoint
CREATE INDEX "page_workspace_id_index" ON "status"."page" USING btree ("workspace_id");--> statement-breakpoint
CREATE UNIQUE INDEX "page_slug_index" ON "status"."page" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "page_monitor_monitor_id_index" ON "status"."page_monitor" USING btree ("monitor_id");