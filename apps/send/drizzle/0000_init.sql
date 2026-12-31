CREATE SCHEMA "send";
--> statement-breakpoint
CREATE TABLE "send"."domain" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"name" text NOT NULL,
	"proof_token" text NOT NULL,
	"proof_found" boolean DEFAULT false NOT NULL,
	"dkim_tokens" text[] NOT NULL,
	"dkim_zone" text NOT NULL,
	"dkim_state" text DEFAULT 'pending' NOT NULL,
	"mail_from_state" text DEFAULT 'pending' NOT NULL,
	"dmarc_found" boolean DEFAULT false NOT NULL,
	"confirmed_at" timestamp with time zone,
	"checked_at" timestamp with time zone,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "domain_workspaceId_name_unique" UNIQUE("workspace_id","name")
);
--> statement-breakpoint
CREATE TABLE "send"."email" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"key_id" uuid,
	"from_header" text NOT NULL,
	"from_domain" text NOT NULL,
	"to" text[] NOT NULL,
	"cc" text[] NOT NULL,
	"bcc" text[] NOT NULL,
	"reply_to" text[] NOT NULL,
	"subject" text NOT NULL,
	"text" text,
	"html" text,
	"headers" jsonb NOT NULL,
	"tags" jsonb NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	"scheduled_at" timestamp with time zone,
	"next_attempt_at" timestamp with time zone NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"last_error" text,
	"ses_message_id" text,
	"sent_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "email_sesMessageId_unique" UNIQUE("ses_message_id")
);
--> statement-breakpoint
CREATE TABLE "send"."email_attachment" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email_id" uuid NOT NULL,
	"filename" text NOT NULL,
	"content_type" text,
	"content_id" text,
	"content" "bytea" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "send"."email_event" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email_id" uuid NOT NULL,
	"workspace_id" uuid NOT NULL,
	"type" text NOT NULL,
	"recipient" text DEFAULT '' NOT NULL,
	"detail" jsonb NOT NULL,
	"happened_at" timestamp with time zone NOT NULL,
	CONSTRAINT "email_event_emailId_type_recipient_unique" UNIQUE("email_id","type","recipient")
);
--> statement-breakpoint
CREATE TABLE "send"."idempotency_key" (
	"workspace_id" uuid NOT NULL,
	"key" text NOT NULL,
	"body_hash" text NOT NULL,
	"email_ids" uuid[] NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "idempotency_key_workspaceId_key_unique" UNIQUE("workspace_id","key")
);
--> statement-breakpoint
CREATE TABLE "send"."api_key" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"name" text NOT NULL,
	"hash" text NOT NULL,
	"start" text NOT NULL,
	"access" text NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_used_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "api_key_hash_unique" UNIQUE("hash")
);
--> statement-breakpoint
CREATE TABLE "send"."rate_window" (
	"bucket" text NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"used" integer NOT NULL,
	CONSTRAINT "rate_window_bucket_started_at_pk" PRIMARY KEY("bucket","started_at")
);
--> statement-breakpoint
CREATE TABLE "send"."sender_pause" (
	"workspace_id" uuid PRIMARY KEY NOT NULL,
	"paused_at" timestamp with time zone,
	"reason" text NOT NULL,
	"count_from" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "send"."suppression" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"address" text NOT NULL,
	"reason" text NOT NULL,
	"email_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "suppression_workspaceId_address_unique" UNIQUE("workspace_id","address")
);
--> statement-breakpoint
CREATE TABLE "send"."webhook" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"url" text NOT NULL,
	"secret" text NOT NULL,
	"events" text[] NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "send"."webhook_delivery" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"webhook_id" uuid NOT NULL,
	"event_type" text NOT NULL,
	"payload" jsonb NOT NULL,
	"state" text DEFAULT 'pending' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"next_attempt_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "send"."email_attachment" ADD CONSTRAINT "email_attachment_email_id_email_id_fk" FOREIGN KEY ("email_id") REFERENCES "send"."email"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "send"."email_event" ADD CONSTRAINT "email_event_email_id_email_id_fk" FOREIGN KEY ("email_id") REFERENCES "send"."email"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "send"."webhook_delivery" ADD CONSTRAINT "webhook_delivery_webhook_id_webhook_id_fk" FOREIGN KEY ("webhook_id") REFERENCES "send"."webhook"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "domain_confirmed_name" ON "send"."domain" USING btree ("name") WHERE "send"."domain"."confirmed_at" is not null;--> statement-breakpoint
CREATE INDEX "domain_checked_at_index" ON "send"."domain" USING btree ("checked_at");--> statement-breakpoint
CREATE INDEX "email_workspace_id_created_at_index" ON "send"."email" USING btree ("workspace_id","created_at");--> statement-breakpoint
CREATE INDEX "email_status_next_attempt_at_index" ON "send"."email" USING btree ("status","next_attempt_at");--> statement-breakpoint
CREATE INDEX "email_attachment_email_id_index" ON "send"."email_attachment" USING btree ("email_id");--> statement-breakpoint
CREATE INDEX "email_event_workspace_id_happened_at_index" ON "send"."email_event" USING btree ("workspace_id","happened_at");--> statement-breakpoint
CREATE INDEX "api_key_workspace_id_index" ON "send"."api_key" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "webhook_workspace_id_index" ON "send"."webhook" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "webhook_delivery_state_next_attempt_at_index" ON "send"."webhook_delivery" USING btree ("state","next_attempt_at");--> statement-breakpoint
CREATE INDEX "webhook_delivery_webhook_id_created_at_index" ON "send"."webhook_delivery" USING btree ("webhook_id","created_at");