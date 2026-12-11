-- Groups belong to the people in them now, not to a workspace. Cursors and pushed writes were per workspace, so apps pull everything again.
DELETE FROM "split"."removed";--> statement-breakpoint
DELETE FROM "split"."pushed";--> statement-breakpoint
DROP INDEX "split"."activity_workspace_id_created_at_index";--> statement-breakpoint
DROP INDEX "split"."group_workspace_id_updated_at_index";--> statement-breakpoint
DROP INDEX "split"."removed_workspace_id_index";--> statement-breakpoint
ALTER TABLE "split"."pushed" DROP CONSTRAINT "pushed_workspace_id_client_id_id_pk";--> statement-breakpoint
ALTER TABLE "split"."pushed" DROP COLUMN "workspace_id";--> statement-breakpoint
ALTER TABLE "split"."pushed" ADD COLUMN "user_id" uuid NOT NULL;--> statement-breakpoint
ALTER TABLE "split"."pushed" ADD CONSTRAINT "pushed_user_id_client_id_id_pk" PRIMARY KEY("user_id","client_id","id");--> statement-breakpoint
ALTER TABLE "split"."removed" DROP COLUMN "workspace_id";--> statement-breakpoint
ALTER TABLE "split"."removed" ADD COLUMN "group_id" uuid NOT NULL;--> statement-breakpoint
CREATE INDEX "group_updated_at_index" ON "split"."group" USING btree ("updated_at");--> statement-breakpoint
CREATE INDEX "person_user_id_index" ON "split"."person" USING btree ("user_id") WHERE "split"."person"."user_id" is not null;--> statement-breakpoint
CREATE INDEX "removed_group_id_index" ON "split"."removed" USING btree ("group_id");--> statement-breakpoint
CREATE OR REPLACE FUNCTION "split"."note_group_removed"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO "split"."removed" ("kind", "id", "group_id") VALUES ('group', OLD.id, OLD.id)
  ON CONFLICT ("kind", "id") DO UPDATE SET "xid" = pg_current_xact_id();
  RETURN OLD;
END
$$;--> statement-breakpoint
-- A cascade from a group delete finds no group, so its people and entries get no row of their own.
CREATE OR REPLACE FUNCTION "split"."note_child_removed"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM "split"."group" g WHERE g.id = OLD.group_id) THEN
    INSERT INTO "split"."removed" ("kind", "id", "group_id") VALUES (TG_ARGV[0], OLD.id, OLD.group_id)
    ON CONFLICT ("kind", "id") DO UPDATE SET "xid" = pg_current_xact_id(), "group_id" = OLD.group_id;
  END IF;
  RETURN OLD;
END
$$;--> statement-breakpoint
ALTER TABLE "split"."activity" DROP COLUMN "workspace_id";--> statement-breakpoint
ALTER TABLE "split"."group" DROP COLUMN "workspace_id";
