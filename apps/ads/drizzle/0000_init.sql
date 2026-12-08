CREATE SCHEMA "ads";
--> statement-breakpoint
CREATE TABLE "ads"."account" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"platform" text NOT NULL,
	"external_id" text NOT NULL,
	"name" text NOT NULL,
	"currency" text NOT NULL,
	"time_zone" text NOT NULL,
	"demo" boolean DEFAULT true NOT NULL,
	"connected_by" uuid NOT NULL,
	"connected_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ads"."month_budget" (
	"workspace_id" uuid PRIMARY KEY NOT NULL,
	"currency" text DEFAULT 'EUR' NOT NULL,
	"google" integer DEFAULT 0 NOT NULL,
	"meta" integer DEFAULT 0 NOT NULL,
	"result_name" text DEFAULT 'result' NOT NULL,
	"updated_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ads"."change" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"account_id" uuid NOT NULL,
	"campaign_id" text NOT NULL,
	"campaign_name" text NOT NULL,
	"kind" text NOT NULL,
	"before" jsonb,
	"after" jsonb NOT NULL,
	"reason" text DEFAULT '' NOT NULL,
	"status" text NOT NULL,
	"agent_name" text,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"decided_by" uuid,
	"decided_at" timestamp with time zone,
	"error" text
);
--> statement-breakpoint
CREATE TABLE "ads"."mock_ad" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"campaign_id" uuid NOT NULL,
	"headline" text NOT NULL,
	"body" text NOT NULL,
	"cta" text NOT NULL,
	"link" text NOT NULL,
	"post_id" uuid,
	"post_title" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ads"."mock_campaign" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"name" text NOT NULL,
	"kind" text NOT NULL,
	"status" text NOT NULL,
	"daily_budget" integer NOT NULL,
	"cpc" integer NOT NULL,
	"ctr_bp" integer NOT NULL,
	"result_bp" integer NOT NULL,
	"start_day" date NOT NULL,
	"end_day" date,
	"page_post_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ads"."mock_day" (
	"campaign_id" uuid NOT NULL,
	"day" date NOT NULL,
	"spend" integer NOT NULL,
	"impressions" integer NOT NULL,
	"clicks" integer NOT NULL,
	"results" integer NOT NULL,
	CONSTRAINT "mock_day_campaign_id_day_pk" PRIMARY KEY("campaign_id","day")
);
--> statement-breakpoint
CREATE TABLE "ads"."mock_page" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"network" text NOT NULL,
	"name" text NOT NULL,
	"handle" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ads"."mock_page_post" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"page_id" uuid NOT NULL,
	"text" text NOT NULL,
	"published_day" date NOT NULL,
	"reactions" integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ads"."change" ADD CONSTRAINT "change_account_id_account_id_fk" FOREIGN KEY ("account_id") REFERENCES "ads"."account"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ads"."mock_ad" ADD CONSTRAINT "mock_ad_campaign_id_mock_campaign_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "ads"."mock_campaign"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ads"."mock_campaign" ADD CONSTRAINT "mock_campaign_account_id_account_id_fk" FOREIGN KEY ("account_id") REFERENCES "ads"."account"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ads"."mock_campaign" ADD CONSTRAINT "mock_campaign_page_post_id_mock_page_post_id_fk" FOREIGN KEY ("page_post_id") REFERENCES "ads"."mock_page_post"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ads"."mock_day" ADD CONSTRAINT "mock_day_campaign_id_mock_campaign_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "ads"."mock_campaign"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ads"."mock_page" ADD CONSTRAINT "mock_page_account_id_account_id_fk" FOREIGN KEY ("account_id") REFERENCES "ads"."account"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ads"."mock_page_post" ADD CONSTRAINT "mock_page_post_page_id_mock_page_id_fk" FOREIGN KEY ("page_id") REFERENCES "ads"."mock_page"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "account_workspace_id_platform_external_id_index" ON "ads"."account" USING btree ("workspace_id","platform","external_id");--> statement-breakpoint
CREATE INDEX "account_workspace_id_index" ON "ads"."account" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "change_workspace_id_status_created_at_index" ON "ads"."change" USING btree ("workspace_id","status","created_at");--> statement-breakpoint
CREATE INDEX "mock_ad_campaign_id_index" ON "ads"."mock_ad" USING btree ("campaign_id");--> statement-breakpoint
CREATE INDEX "mock_campaign_account_id_index" ON "ads"."mock_campaign" USING btree ("account_id");--> statement-breakpoint
CREATE INDEX "mock_page_account_id_index" ON "ads"."mock_page" USING btree ("account_id");--> statement-breakpoint
CREATE INDEX "mock_page_post_page_id_index" ON "ads"."mock_page_post" USING btree ("page_id");