CREATE SCHEMA IF NOT EXISTS "campaigns";
--> statement-breakpoint
CREATE TABLE "campaigns"."block" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"address" text NOT NULL,
	"reason" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "block_workspaceId_address_unique" UNIQUE("workspace_id","address")
);
--> statement-breakpoint
CREATE TABLE "campaigns"."campaign" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"subject" text DEFAULT '' NOT NULL,
	"preview_text" text DEFAULT '' NOT NULL,
	"parts" jsonb NOT NULL,
	"tags" text[] DEFAULT '{}' NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"scheduled_at" timestamp with time zone,
	"started_at" timestamp with time zone,
	"finished_at" timestamp with time zone,
	"hold_until" timestamp with time zone,
	"note" text DEFAULT '' NOT NULL,
	"created_by" uuid NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "campaigns"."recipient" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"campaign_id" uuid NOT NULL,
	"workspace_id" uuid NOT NULL,
	"address" text NOT NULL,
	"status" text DEFAULT 'waiting' NOT NULL,
	"reason" text DEFAULT '' NOT NULL,
	"tries" integer DEFAULT 0 NOT NULL,
	"posted_at" timestamp with time zone,
	"lease_until" timestamp with time zone,
	"unsubscribed_at" timestamp with time zone,
	CONSTRAINT "recipient_campaignId_address_unique" UNIQUE("campaign_id","address")
);
--> statement-breakpoint
CREATE TABLE "campaigns"."contact" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"address" text NOT NULL,
	"name" text DEFAULT '' NOT NULL,
	"tags" text[] DEFAULT '{}' NOT NULL,
	"consent_at" timestamp with time zone,
	"consent_source" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "contact_workspaceId_address_unique" UNIQUE("workspace_id","address")
);
--> statement-breakpoint
CREATE TABLE "campaigns"."sender" (
	"workspace_id" uuid PRIMARY KEY NOT NULL,
	"send_key" text,
	"webhook_secret" text,
	"from_name" text DEFAULT '' NOT NULL,
	"from_address" text DEFAULT '' NOT NULL,
	"reply_to" text DEFAULT '' NOT NULL,
	"postal_address" text DEFAULT '' NOT NULL,
	"accent" text DEFAULT '#1f6f54' NOT NULL
);
--> statement-breakpoint
ALTER TABLE "campaigns"."recipient" ADD CONSTRAINT "recipient_campaign_id_campaign_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"."campaign"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "campaign_workspace_id_updated_at_index" ON "campaigns"."campaign" USING btree ("workspace_id","updated_at");--> statement-breakpoint
CREATE INDEX "campaign_status_index" ON "campaigns"."campaign" USING btree ("status");--> statement-breakpoint
CREATE INDEX "recipient_status_lease_until_index" ON "campaigns"."recipient" USING btree ("status","lease_until");--> statement-breakpoint
CREATE INDEX "recipient_workspace_id_address_index" ON "campaigns"."recipient" USING btree ("workspace_id","address");--> statement-breakpoint
CREATE INDEX "contact_workspace_id_created_at_index" ON "campaigns"."contact" USING btree ("workspace_id","created_at");