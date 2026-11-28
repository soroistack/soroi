CREATE TABLE "domain_contact" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"organisation" text,
	"email" text NOT NULL,
	"phone" text NOT NULL,
	"street" text NOT NULL,
	"city" text NOT NULL,
	"postal_code" text NOT NULL,
	"state" text,
	"country" text NOT NULL,
	"registry_code" text,
	"vat_number" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "domain_contact_workspaceId_unique" UNIQUE("workspace_id")
);
--> statement-breakpoint
CREATE TABLE "domain_order" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"registration_id" uuid,
	"order_key" text NOT NULL,
	"plan_id" uuid,
	"kind" text NOT NULL,
	"domain" text NOT NULL,
	"registrar" text NOT NULL,
	"years" integer DEFAULT 1 NOT NULL,
	"amount_cents" integer NOT NULL,
	"registrar_cost" jsonb NOT NULL,
	"status" text DEFAULT 'quoted' NOT NULL,
	"payment_intent_id" text,
	"refund_id" text,
	"failure_reason" text,
	"charged_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "domain_order_orderKey_unique" UNIQUE("order_key")
);
--> statement-breakpoint
CREATE TABLE "domain_registration" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"name" text NOT NULL,
	"tld" text NOT NULL,
	"registrar" text NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"zone_resource_id" uuid,
	"expires_at" timestamp with time zone NOT NULL,
	"auto_renew" boolean DEFAULT true NOT NULL,
	"renewal_cents" integer NOT NULL,
	"nameservers_set_at" timestamp with time zone,
	"reminded_days" integer,
	"renewal_attempts" integer DEFAULT 0 NOT NULL,
	"next_renewal_attempt_at" timestamp with time zone,
	"suspended_at" timestamp with time zone,
	"suspended_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "domain_registration_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "domain_setting" (
	"key" text PRIMARY KEY NOT NULL,
	"value" text NOT NULL,
	"updated_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "domain_spend_cap" (
	"workspace_id" uuid PRIMARY KEY NOT NULL,
	"yearly_cap_cents" integer NOT NULL,
	"updated_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "registrar_balance" (
	"registrar" text PRIMARY KEY NOT NULL,
	"balance" jsonb NOT NULL,
	"balance_eur_cents" integer NOT NULL,
	"checked_at" timestamp with time zone NOT NULL,
	"low_since" timestamp with time zone,
	"alerted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "registrar_webhook_event" (
	"id" text PRIMARY KEY NOT NULL,
	"registrar" text NOT NULL,
	"type" text NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "domain_contact" ADD CONSTRAINT "domain_contact_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "domain_order" ADD CONSTRAINT "domain_order_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "domain_order" ADD CONSTRAINT "domain_order_registration_id_domain_registration_id_fk" FOREIGN KEY ("registration_id") REFERENCES "public"."domain_registration"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "domain_registration" ADD CONSTRAINT "domain_registration_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "domain_registration" ADD CONSTRAINT "domain_registration_zone_resource_id_cloud_resource_id_fk" FOREIGN KEY ("zone_resource_id") REFERENCES "public"."cloud_resource"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "domain_spend_cap" ADD CONSTRAINT "domain_spend_cap_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "domain_order_workspace_idx" ON "domain_order" USING btree ("workspace_id","created_at");--> statement-breakpoint
CREATE INDEX "domain_order_charged_idx" ON "domain_order" USING btree ("workspace_id","charged_at") WHERE "domain_order"."charged_at" is not null;--> statement-breakpoint
CREATE INDEX "domain_registration_workspace_idx" ON "domain_registration" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "domain_registration_expiry_idx" ON "domain_registration" USING btree ("expires_at");