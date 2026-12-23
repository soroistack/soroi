CREATE TABLE "split"."pushed" (
	"workspace_id" uuid NOT NULL,
	"client_id" text NOT NULL,
	"id" uuid NOT NULL,
	"result" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pushed_workspace_id_client_id_id_pk" PRIMARY KEY("workspace_id","client_id","id")
);
--> statement-breakpoint
CREATE TABLE "split"."removed" (
	"kind" text NOT NULL,
	"id" uuid NOT NULL,
	"workspace_id" uuid NOT NULL,
	"xid" "xid8" DEFAULT pg_current_xact_id() NOT NULL,
	CONSTRAINT "removed_kind_id_pk" PRIMARY KEY("kind","id")
);
--> statement-breakpoint
ALTER TABLE "split"."entry" ADD COLUMN "revision" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "split"."entry" ADD COLUMN "client_id" text;--> statement-breakpoint
ALTER TABLE "split"."entry" ADD COLUMN "xid" "xid8" DEFAULT pg_current_xact_id() NOT NULL;--> statement-breakpoint
ALTER TABLE "split"."group" ADD COLUMN "xid" "xid8" DEFAULT pg_current_xact_id() NOT NULL;--> statement-breakpoint
ALTER TABLE "split"."person" ADD COLUMN "xid" "xid8" DEFAULT pg_current_xact_id() NOT NULL;--> statement-breakpoint
CREATE INDEX "pushed_created_at_index" ON "split"."pushed" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "removed_workspace_id_index" ON "split"."removed" USING btree ("workspace_id");--> statement-breakpoint
CREATE FUNCTION "split"."stamp_xid"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.xid := pg_current_xact_id();
  RETURN NEW;
END
$$;--> statement-breakpoint
CREATE TRIGGER "group_stamp_xid" BEFORE UPDATE ON "split"."group" FOR EACH ROW EXECUTE FUNCTION "split"."stamp_xid"();--> statement-breakpoint
CREATE TRIGGER "person_stamp_xid" BEFORE UPDATE ON "split"."person" FOR EACH ROW EXECUTE FUNCTION "split"."stamp_xid"();--> statement-breakpoint
CREATE TRIGGER "entry_stamp_xid" BEFORE UPDATE ON "split"."entry" FOR EACH ROW EXECUTE FUNCTION "split"."stamp_xid"();--> statement-breakpoint
CREATE FUNCTION "split"."note_group_removed"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO "split"."removed" ("kind", "id", "workspace_id") VALUES ('group', OLD.id, OLD.workspace_id)
  ON CONFLICT ("kind", "id") DO UPDATE SET "xid" = pg_current_xact_id();
  RETURN OLD;
END
$$;--> statement-breakpoint
-- A cascade from a group delete finds no group, so its people and entries get no row of their own.
CREATE FUNCTION "split"."note_child_removed"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE ws uuid;
BEGIN
  SELECT g.workspace_id INTO ws FROM "split"."group" g WHERE g.id = OLD.group_id;
  IF ws IS NOT NULL THEN
    INSERT INTO "split"."removed" ("kind", "id", "workspace_id") VALUES (TG_ARGV[0], OLD.id, ws)
    ON CONFLICT ("kind", "id") DO UPDATE SET "xid" = pg_current_xact_id();
  END IF;
  RETURN OLD;
END
$$;--> statement-breakpoint
CREATE TRIGGER "group_note_removed" AFTER DELETE ON "split"."group" FOR EACH ROW EXECUTE FUNCTION "split"."note_group_removed"();--> statement-breakpoint
CREATE TRIGGER "person_note_removed" AFTER DELETE ON "split"."person" FOR EACH ROW EXECUTE FUNCTION "split"."note_child_removed"('person');--> statement-breakpoint
CREATE TRIGGER "entry_note_removed" AFTER DELETE ON "split"."entry" FOR EACH ROW EXECUTE FUNCTION "split"."note_child_removed"('entry');
