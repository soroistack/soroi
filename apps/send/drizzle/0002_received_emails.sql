CREATE TABLE "send"."received_email" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"ses_message_id" text NOT NULL,
	"from_header" text NOT NULL,
	"to" text[] NOT NULL,
	"received_for" text[] NOT NULL,
	"subject" text,
	"text" text,
	"html" text,
	"message_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "received_email_sesMessageId_workspaceId_unique" UNIQUE("ses_message_id","workspace_id")
);
--> statement-breakpoint
DELETE FROM "send"."sender_pause";--> statement-breakpoint
ALTER TABLE "send"."sender_pause" DROP CONSTRAINT "sender_pause_pkey";--> statement-breakpoint
ALTER TABLE "send"."sender_pause" ADD COLUMN "domain" text NOT NULL;--> statement-breakpoint
ALTER TABLE "send"."sender_pause" ADD CONSTRAINT "sender_pause_workspace_id_domain_pk" PRIMARY KEY("workspace_id","domain");--> statement-breakpoint
CREATE INDEX "received_email_created_at_index" ON "send"."received_email" USING btree ("created_at");