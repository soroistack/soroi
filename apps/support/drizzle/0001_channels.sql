CREATE TABLE "support"."channel" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"inbox_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"external_id" text NOT NULL,
	"account_id" text NOT NULL,
	"name" text NOT NULL,
	"handle" text,
	"token_encrypted" text,
	"problem" text,
	"connected_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "support"."conversation" ADD COLUMN "channel_id" uuid;--> statement-breakpoint
ALTER TABLE "support"."conversation" ADD COLUMN "customer_ref" text;--> statement-breakpoint
ALTER TABLE "support"."conversation" ADD COLUMN "customer_handle" text;--> statement-breakpoint
ALTER TABLE "support"."conversation" ADD COLUMN "customer_avatar_url" text;--> statement-breakpoint
ALTER TABLE "support"."conversation" ADD COLUMN "last_customer_message_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "support"."message" ADD COLUMN "attachments" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "support"."message" ADD COLUMN "external_id" text;--> statement-breakpoint
ALTER TABLE "support"."message" ADD COLUMN "deleted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "support"."channel" ADD CONSTRAINT "channel_inbox_id_inbox_id_fk" FOREIGN KEY ("inbox_id") REFERENCES "support"."inbox"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "channel_kind_external_id_index" ON "support"."channel" USING btree ("kind","external_id") WHERE "support"."channel"."token_encrypted" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "channel_workspace_id_kind_external_id_index" ON "support"."channel" USING btree ("workspace_id","kind","external_id");--> statement-breakpoint
CREATE INDEX "channel_account_id_index" ON "support"."channel" USING btree ("account_id");--> statement-breakpoint
ALTER TABLE "support"."conversation" ADD CONSTRAINT "conversation_channel_id_channel_id_fk" FOREIGN KEY ("channel_id") REFERENCES "support"."channel"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "conversation_channel_id_customer_ref_index" ON "support"."conversation" USING btree ("channel_id","customer_ref");--> statement-breakpoint
CREATE UNIQUE INDEX "message_workspace_id_external_id_index" ON "support"."message" USING btree ("workspace_id","external_id");