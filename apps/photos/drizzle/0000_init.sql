CREATE SCHEMA "photos";
--> statement-breakpoint
CREATE TYPE "photos"."album_access" AS ENUM('none', 'view', 'add');--> statement-breakpoint
CREATE TYPE "photos"."media_kind" AS ENUM('photo', 'video');--> statement-breakpoint
CREATE TABLE "photos"."album" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"owner_id" uuid NOT NULL,
	"title" text NOT NULL,
	"cover_id" uuid,
	"workspace_access" "photos"."album_access" DEFAULT 'none' NOT NULL,
	"share_token" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "album_shareToken_unique" UNIQUE("share_token")
);
--> statement-breakpoint
CREATE TABLE "photos"."album_item" (
	"album_id" uuid NOT NULL,
	"media_id" uuid NOT NULL,
	"added_by" uuid NOT NULL,
	"added_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "album_item_album_id_media_id_pk" PRIMARY KEY("album_id","media_id")
);
--> statement-breakpoint
CREATE TABLE "photos"."media" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"owner_id" uuid NOT NULL,
	"kind" "photos"."media_kind" NOT NULL,
	"file_name" text NOT NULL,
	"mime" text NOT NULL,
	"size" bigint NOT NULL,
	"sha256" text NOT NULL,
	"width" integer DEFAULT 0 NOT NULL,
	"height" integer DEFAULT 0 NOT NULL,
	"duration_ms" integer,
	"taken_at" timestamp NOT NULL,
	"latitude" double precision,
	"longitude" double precision,
	"place" text,
	"camera" text,
	"settings" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"labels" text[] DEFAULT '{}'::text[] NOT NULL,
	"favorite" boolean DEFAULT false NOT NULL,
	"has_thumb" boolean DEFAULT false NOT NULL,
	"uploaded_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "photos"."album" ADD CONSTRAINT "album_cover_id_media_id_fk" FOREIGN KEY ("cover_id") REFERENCES "photos"."media"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photos"."album_item" ADD CONSTRAINT "album_item_album_id_album_id_fk" FOREIGN KEY ("album_id") REFERENCES "photos"."album"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photos"."album_item" ADD CONSTRAINT "album_item_media_id_media_id_fk" FOREIGN KEY ("media_id") REFERENCES "photos"."media"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "album_workspace_idx" ON "photos"."album" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "album_item_media_idx" ON "photos"."album_item" USING btree ("media_id");--> statement-breakpoint
CREATE UNIQUE INDEX "media_owner_file_unique" ON "photos"."media" USING btree ("workspace_id","owner_id","sha256");--> statement-breakpoint
CREATE INDEX "media_owner_taken_idx" ON "photos"."media" USING btree ("workspace_id","owner_id","taken_at");