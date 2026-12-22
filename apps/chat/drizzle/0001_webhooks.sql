CREATE TABLE "chat"."webhook" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"channel_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"secret" text NOT NULL,
	"url" text,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_used_at" timestamp with time zone,
	"last_status" text,
	CONSTRAINT "webhook_secret_unique" UNIQUE("secret")
);
--> statement-breakpoint
CREATE TABLE "chat"."webhook_delivery" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"webhook_id" uuid NOT NULL,
	"payload" jsonb NOT NULL,
	"state" text DEFAULT 'pending' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"next_attempt_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "chat"."message" ADD COLUMN "bot_name" text;--> statement-breakpoint
ALTER TABLE "chat"."message" ADD COLUMN "bot_icon_url" text;--> statement-breakpoint
ALTER TABLE "chat"."webhook" ADD CONSTRAINT "webhook_channel_id_channel_id_fk" FOREIGN KEY ("channel_id") REFERENCES "chat"."channel"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat"."webhook_delivery" ADD CONSTRAINT "webhook_delivery_webhook_id_webhook_id_fk" FOREIGN KEY ("webhook_id") REFERENCES "chat"."webhook"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "webhook_channel_id_index" ON "chat"."webhook" USING btree ("channel_id");--> statement-breakpoint
CREATE INDEX "webhook_delivery_state_next_attempt_at_index" ON "chat"."webhook_delivery" USING btree ("state","next_attempt_at");