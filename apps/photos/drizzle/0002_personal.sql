CREATE TYPE "photos"."share_level" AS ENUM('view', 'add');--> statement-breakpoint
CREATE TABLE "photos"."album_share" (
	"album_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"level" "photos"."share_level" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "album_share_album_id_user_id_pk" PRIMARY KEY("album_id","user_id")
);
--> statement-breakpoint
DROP INDEX "photos"."album_workspace_idx";--> statement-breakpoint
DROP INDEX "photos"."media_owner_file_unique";--> statement-breakpoint
DROP INDEX "photos"."media_owner_taken_idx";--> statement-breakpoint
-- Photos belong to the person now, not to a workspace. Keeps the oldest Private password of each person.
DELETE FROM "photos"."private_vault" v
USING "photos"."private_vault" o
WHERE v."owner_id" = o."owner_id"
	AND (v."created_at", v."workspace_id") > (o."created_at", o."workspace_id");--> statement-breakpoint
ALTER TABLE "photos"."private_vault" DROP CONSTRAINT "private_vault_workspace_id_owner_id_pk";--> statement-breakpoint
ALTER TABLE "photos"."private_vault" ADD PRIMARY KEY ("owner_id");--> statement-breakpoint
ALTER TABLE "photos"."album_share" ADD CONSTRAINT "album_share_album_id_album_id_fk" FOREIGN KEY ("album_id") REFERENCES "photos"."album"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "album_share_user_idx" ON "photos"."album_share" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "album_owner_idx" ON "photos"."album" USING btree ("owner_id");--> statement-breakpoint
CREATE UNIQUE INDEX "media_owner_file_unique" ON "photos"."media" USING btree ("owner_id","sha256");--> statement-breakpoint
CREATE INDEX "media_owner_taken_idx" ON "photos"."media" USING btree ("owner_id","taken_at");--> statement-breakpoint
-- An album shared with its workspace becomes a share for each other member of that workspace.
INSERT INTO "photos"."album_share" ("album_id", "user_id", "level")
SELECT a."id", m."user_id", a."workspace_access"::text::"photos"."share_level"
FROM "photos"."album" a
JOIN "auth"."members" m ON m."workspace_id" = a."workspace_id"
WHERE a."workspace_access" <> 'none' AND m."user_id" <> a."owner_id"
ON CONFLICT DO NOTHING;--> statement-breakpoint
ALTER TABLE "photos"."album" DROP COLUMN "workspace_id";--> statement-breakpoint
ALTER TABLE "photos"."album" DROP COLUMN "workspace_access";--> statement-breakpoint
ALTER TABLE "photos"."media" DROP COLUMN "workspace_id";--> statement-breakpoint
ALTER TABLE "photos"."private_vault" DROP COLUMN "workspace_id";