CREATE SCHEMA "chat";
--> statement-breakpoint
CREATE TABLE "chat"."channel" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"name" text,
	"topic" text DEFAULT '' NOT NULL,
	"direct_key" text,
	"is_default" boolean DEFAULT false NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"archived_at" timestamp with time zone,
	"last_message_at" timestamp with time zone,
	"xid" "xid8" DEFAULT pg_current_xact_id() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "chat"."channel_member" (
	"channel_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_read_seq" bigint DEFAULT 0 NOT NULL,
	"xid" "xid8" DEFAULT pg_current_xact_id() NOT NULL,
	CONSTRAINT "channel_member_channel_id_user_id_pk" PRIMARY KEY("channel_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "chat"."attachment" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"channel_id" uuid NOT NULL,
	"message_id" uuid,
	"uploader_id" uuid NOT NULL,
	"name" text NOT NULL,
	"type" text NOT NULL,
	"size" integer NOT NULL,
	"width" integer,
	"height" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"xid" "xid8" DEFAULT pg_current_xact_id() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "chat"."message" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"seq" bigserial NOT NULL,
	"workspace_id" uuid NOT NULL,
	"channel_id" uuid NOT NULL,
	"parent_id" uuid,
	"author_id" uuid NOT NULL,
	"body" text NOT NULL,
	"mentions" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"notify" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"reply_count" integer DEFAULT 0 NOT NULL,
	"last_reply_seq" bigint,
	"last_reply_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"edited_at" timestamp with time zone,
	"deleted_at" timestamp with time zone,
	"via" text,
	"xid" "xid8" DEFAULT pg_current_xact_id() NOT NULL,
	CONSTRAINT "message_seq_unique" UNIQUE("seq")
);
--> statement-breakpoint
ALTER TABLE "chat"."channel_member" ADD CONSTRAINT "channel_member_channel_id_channel_id_fk" FOREIGN KEY ("channel_id") REFERENCES "chat"."channel"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat"."attachment" ADD CONSTRAINT "attachment_channel_id_channel_id_fk" FOREIGN KEY ("channel_id") REFERENCES "chat"."channel"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat"."attachment" ADD CONSTRAINT "attachment_message_id_message_id_fk" FOREIGN KEY ("message_id") REFERENCES "chat"."message"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat"."message" ADD CONSTRAINT "message_channel_id_channel_id_fk" FOREIGN KEY ("channel_id") REFERENCES "chat"."channel"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "channel_workspace_id_name_index" ON "chat"."channel" USING btree ("workspace_id","name") WHERE "chat"."channel"."kind" = 'channel';--> statement-breakpoint
CREATE UNIQUE INDEX "channel_workspace_id_direct_key_index" ON "chat"."channel" USING btree ("workspace_id","direct_key") WHERE "chat"."channel"."kind" = 'direct';--> statement-breakpoint
CREATE UNIQUE INDEX "channel_one_default" ON "chat"."channel" USING btree ("workspace_id") WHERE "chat"."channel"."is_default";--> statement-breakpoint
CREATE INDEX "channel_workspace_id_xid_index" ON "chat"."channel" USING btree ("workspace_id","xid");--> statement-breakpoint
CREATE INDEX "channel_member_user_id_index" ON "chat"."channel_member" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "attachment_message_id_index" ON "chat"."attachment" USING btree ("message_id");--> statement-breakpoint
CREATE INDEX "attachment_workspace_id_xid_index" ON "chat"."attachment" USING btree ("workspace_id","xid");--> statement-breakpoint
CREATE INDEX "message_channel_id_seq_index" ON "chat"."message" USING btree ("channel_id","seq");--> statement-breakpoint
CREATE INDEX "message_parent_id_seq_index" ON "chat"."message" USING btree ("parent_id","seq");--> statement-breakpoint
CREATE INDEX "message_notify_index" ON "chat"."message" USING gin ("notify");--> statement-breakpoint
CREATE INDEX "message_workspace_id_xid_index" ON "chat"."message" USING btree ("workspace_id","xid");--> statement-breakpoint
CREATE FUNCTION "chat"."stamp_xid"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.xid := pg_current_xact_id();
  RETURN NEW;
END
$$;--> statement-breakpoint
CREATE TRIGGER "channel_stamp_xid" BEFORE UPDATE ON "chat"."channel" FOR EACH ROW EXECUTE FUNCTION "chat"."stamp_xid"();--> statement-breakpoint
CREATE TRIGGER "channel_member_stamp_xid" BEFORE UPDATE ON "chat"."channel_member" FOR EACH ROW EXECUTE FUNCTION "chat"."stamp_xid"();--> statement-breakpoint
CREATE TRIGGER "message_stamp_xid" BEFORE UPDATE ON "chat"."message" FOR EACH ROW EXECUTE FUNCTION "chat"."stamp_xid"();--> statement-breakpoint
CREATE TRIGGER "attachment_stamp_xid" BEFORE UPDATE ON "chat"."attachment" FOR EACH ROW EXECUTE FUNCTION "chat"."stamp_xid"();