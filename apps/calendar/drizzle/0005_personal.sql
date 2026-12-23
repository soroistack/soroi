-- Calendars belong to the person now, not to a workspace. Keeps one settings row per person: the one with a holiday country, else any.
DELETE FROM "calendar"."viewer" v
USING "calendar"."viewer" o
WHERE v."user_id" = o."user_id"
	AND (v."holiday_country" IS NULL, v."workspace_id") > (o."holiday_country" IS NULL, o."workspace_id");--> statement-breakpoint
-- Each workspace made its own "Personal". Removes the empty, unshared copies when the person has another calendar of their own.
DELETE FROM "calendar"."calendar" c
WHERE c."feed_url" IS NULL
	AND c."name" = 'Personal'
	AND NOT EXISTS (SELECT 1 FROM "calendar"."event" e WHERE e."calendar_id" = c."id")
	AND NOT EXISTS (SELECT 1 FROM "calendar"."share" s WHERE s."calendar_id" = c."id")
	AND EXISTS (
		SELECT 1 FROM "calendar"."calendar" o
		WHERE o."owner_id" = c."owner_id"
			AND o."id" <> c."id"
			AND o."feed_url" IS NULL
			AND (
				EXISTS (SELECT 1 FROM "calendar"."event" e2 WHERE e2."calendar_id" = o."id")
				OR (o."created_at", o."id") < (c."created_at", c."id")
			)
	);--> statement-breakpoint
DROP INDEX "calendar"."calendar_workspace_id_owner_id_index";--> statement-breakpoint
ALTER TABLE "calendar"."viewer" DROP CONSTRAINT "viewer_user_id_workspace_id_pk";--> statement-breakpoint
ALTER TABLE "calendar"."viewer" ADD PRIMARY KEY ("user_id");--> statement-breakpoint
CREATE INDEX "calendar_owner_id_index" ON "calendar"."calendar" USING btree ("owner_id");--> statement-breakpoint
ALTER TABLE "calendar"."calendar" DROP COLUMN "workspace_id";--> statement-breakpoint
ALTER TABLE "calendar"."calendar" DROP COLUMN "workspace_access";--> statement-breakpoint
ALTER TABLE "calendar"."viewer" DROP COLUMN "workspace_id";
