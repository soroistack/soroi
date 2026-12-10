CREATE TABLE "map"."live_location" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"paused" boolean DEFAULT false NOT NULL,
	"push_token" text,
	"platform" text,
	"lng" double precision,
	"lat" double precision,
	"accuracy" real,
	"fixed_at" timestamp with time zone,
	"since" timestamp with time zone,
	"checked_at" timestamp with time zone,
	"source" text,
	"battery" smallint,
	"pinged_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "map"."location_share" (
	"owner_id" uuid NOT NULL,
	"viewer_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "location_share_owner_id_viewer_id_pk" PRIMARY KEY("owner_id","viewer_id")
);
--> statement-breakpoint
CREATE TABLE "map"."share_invite" (
	"id" text PRIMARY KEY NOT NULL,
	"owner_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE INDEX "location_share_viewer_id_index" ON "map"."location_share" USING btree ("viewer_id");