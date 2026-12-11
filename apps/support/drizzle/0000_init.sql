CREATE SCHEMA "support";
--> statement-breakpoint
CREATE TABLE "support"."conversation" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"inbox_id" uuid NOT NULL,
	"number" integer NOT NULL,
	"subject" text NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"assignee_id" uuid,
	"customer_name" text,
	"customer_email" text,
	"visitor_hash" text,
	"channel" text NOT NULL,
	"page_url" text,
	"reply_key" text NOT NULL,
	"last_email_message_id" text,
	"waiting" boolean DEFAULT true NOT NULL,
	"preview" text DEFAULT '' NOT NULL,
	"last_message_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"closed_at" timestamp with time zone,
	CONSTRAINT "conversation_replyKey_unique" UNIQUE("reply_key")
);
--> statement-breakpoint
CREATE TABLE "support"."message" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conversation_id" uuid NOT NULL,
	"workspace_id" uuid NOT NULL,
	"author" text NOT NULL,
	"author_id" uuid,
	"via" text,
	"source" text NOT NULL,
	"body" text NOT NULL,
	"email_message_id" text,
	"emailed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "support"."inbox" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"name" text NOT NULL,
	"greeting" text NOT NULL,
	"public_key" text NOT NULL,
	"email_name" text NOT NULL,
	"notify_email" text,
	"allowed_origins" text[] DEFAULT '{}'::text[] NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "inbox_workspaceId_unique" UNIQUE("workspace_id"),
	CONSTRAINT "inbox_publicKey_unique" UNIQUE("public_key"),
	CONSTRAINT "inbox_emailName_unique" UNIQUE("email_name")
);
--> statement-breakpoint
ALTER TABLE "support"."conversation" ADD CONSTRAINT "conversation_inbox_id_inbox_id_fk" FOREIGN KEY ("inbox_id") REFERENCES "support"."inbox"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support"."message" ADD CONSTRAINT "message_conversation_id_conversation_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "support"."conversation"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "conversation_workspace_id_number_index" ON "support"."conversation" USING btree ("workspace_id","number");--> statement-breakpoint
CREATE INDEX "conversation_workspace_id_status_last_message_at_index" ON "support"."conversation" USING btree ("workspace_id","status","last_message_at");--> statement-breakpoint
CREATE INDEX "conversation_inbox_id_visitor_hash_index" ON "support"."conversation" USING btree ("inbox_id","visitor_hash");--> statement-breakpoint
CREATE INDEX "message_conversation_id_created_at_index" ON "support"."message" USING btree ("conversation_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "message_workspace_id_email_message_id_index" ON "support"."message" USING btree ("workspace_id","email_message_id");