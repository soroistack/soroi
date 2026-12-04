CREATE SCHEMA "calendar";
--> statement-breakpoint
CREATE TABLE "calendar"."calendar" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"owner_id" uuid NOT NULL,
	"name" text NOT NULL,
	"color" text NOT NULL,
	"workspace_access" text DEFAULT 'none' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "calendar"."share" (
	"calendar_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"level" text NOT NULL,
	CONSTRAINT "share_calendar_id_user_id_pk" PRIMARY KEY("calendar_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "calendar"."subscription" (
	"user_id" uuid NOT NULL,
	"calendar_id" uuid NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "subscription_user_id_calendar_id_pk" PRIMARY KEY("user_id","calendar_id")
);
--> statement-breakpoint
CREATE TABLE "calendar"."viewer" (
	"user_id" uuid NOT NULL,
	"workspace_id" uuid NOT NULL,
	"notes_active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "viewer_user_id_workspace_id_pk" PRIMARY KEY("user_id","workspace_id")
);
--> statement-breakpoint
CREATE TABLE "calendar"."event" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"calendar_id" uuid NOT NULL,
	"title" text NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"all_day" boolean DEFAULT false NOT NULL,
	"repeat" text DEFAULT 'none' NOT NULL,
	"repeat_until" date,
	"location" text DEFAULT '' NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"created_by" uuid NOT NULL,
	"updated_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "calendar"."share" ADD CONSTRAINT "share_calendar_id_calendar_id_fk" FOREIGN KEY ("calendar_id") REFERENCES "calendar"."calendar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "calendar"."subscription" ADD CONSTRAINT "subscription_calendar_id_calendar_id_fk" FOREIGN KEY ("calendar_id") REFERENCES "calendar"."calendar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "calendar"."event" ADD CONSTRAINT "event_calendar_id_calendar_id_fk" FOREIGN KEY ("calendar_id") REFERENCES "calendar"."calendar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "calendar_workspace_id_owner_id_index" ON "calendar"."calendar" USING btree ("workspace_id","owner_id");--> statement-breakpoint
CREATE INDEX "share_user_id_index" ON "calendar"."share" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "event_calendar_id_starts_at_index" ON "calendar"."event" USING btree ("calendar_id","starts_at");