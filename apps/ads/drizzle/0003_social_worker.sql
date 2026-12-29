CREATE TABLE "ads"."social_worker" (
	"workspace_id" uuid PRIMARY KEY NOT NULL,
	"daily_at" text,
	"requested_at" timestamp with time zone,
	"computer" text,
	"seen_at" timestamp with time zone
);
