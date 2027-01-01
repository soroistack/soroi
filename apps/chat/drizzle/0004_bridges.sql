CREATE TABLE "chat"."bridge" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"channel_id" uuid NOT NULL,
	"bot_id" uuid NOT NULL,
	"external_id" text NOT NULL,
	"name" text NOT NULL,
	"secrets" text,
	"last_error" text,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "chat"."bridge_bot" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"service" text NOT NULL,
	"name" text,
	"external_id" text,
	"user_id" text,
	"secrets" text,
	"last_error" text,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "chat"."bridge_code" (
	"code" text PRIMARY KEY NOT NULL,
	"bot_id" uuid NOT NULL,
	"channel_id" uuid NOT NULL,
	"created_by" uuid NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "chat"."bridge_job" (
	"seq" bigserial PRIMARY KEY NOT NULL,
	"bridge_id" uuid NOT NULL,
	"message_id" uuid NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"next_attempt_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "chat"."bridge_message" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"bridge_id" uuid NOT NULL,
	"message_id" uuid NOT NULL,
	"origin" text NOT NULL,
	"part" integer DEFAULT 0 NOT NULL,
	"external_id" text NOT NULL,
	"thread_id" text,
	"files" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"edited_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "chat"."bridge" ADD CONSTRAINT "bridge_channel_id_channel_id_fk" FOREIGN KEY ("channel_id") REFERENCES "chat"."channel"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat"."bridge" ADD CONSTRAINT "bridge_bot_id_bridge_bot_id_fk" FOREIGN KEY ("bot_id") REFERENCES "chat"."bridge_bot"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat"."bridge_code" ADD CONSTRAINT "bridge_code_bot_id_bridge_bot_id_fk" FOREIGN KEY ("bot_id") REFERENCES "chat"."bridge_bot"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat"."bridge_code" ADD CONSTRAINT "bridge_code_channel_id_channel_id_fk" FOREIGN KEY ("channel_id") REFERENCES "chat"."channel"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat"."bridge_job" ADD CONSTRAINT "bridge_job_bridge_id_bridge_id_fk" FOREIGN KEY ("bridge_id") REFERENCES "chat"."bridge"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat"."bridge_message" ADD CONSTRAINT "bridge_message_bridge_id_bridge_id_fk" FOREIGN KEY ("bridge_id") REFERENCES "chat"."bridge"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "bridge_channel_id_bot_id_index" ON "chat"."bridge" USING btree ("channel_id","bot_id");--> statement-breakpoint
CREATE UNIQUE INDEX "bridge_bot_id_external_id_index" ON "chat"."bridge" USING btree ("bot_id","external_id");--> statement-breakpoint
CREATE UNIQUE INDEX "bridge_bot_workspace_id_service_index" ON "chat"."bridge_bot" USING btree ("workspace_id","service");--> statement-breakpoint
CREATE UNIQUE INDEX "bridge_bot_service_external_id_index" ON "chat"."bridge_bot" USING btree ("service","external_id");--> statement-breakpoint
CREATE INDEX "bridge_job_bridge_id_seq_index" ON "chat"."bridge_job" USING btree ("bridge_id","seq");--> statement-breakpoint
CREATE UNIQUE INDEX "bridge_message_bridge_id_external_id_index" ON "chat"."bridge_message" USING btree ("bridge_id","external_id");--> statement-breakpoint
CREATE UNIQUE INDEX "bridge_message_bridge_id_message_id_part_index" ON "chat"."bridge_message" USING btree ("bridge_id","message_id","part");--> statement-breakpoint
CREATE INDEX "bridge_message_message_id_index" ON "chat"."bridge_message" USING btree ("message_id");