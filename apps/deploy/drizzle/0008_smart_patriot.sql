CREATE TABLE "one_off_invoice" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"stripe_invoice_id" text NOT NULL,
	"description" text NOT NULL,
	"amount_cents" integer NOT NULL,
	"tax_cents" integer DEFAULT 0 NOT NULL,
	"total_cents" integer NOT NULL,
	"status" text NOT NULL,
	"hosted_invoice_url" text,
	"credit_note_id" text,
	"paid_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "one_off_invoice_stripeInvoiceId_unique" UNIQUE("stripe_invoice_id")
);
--> statement-breakpoint
ALTER TABLE "domain_order" ADD COLUMN "invoice_id" text;--> statement-breakpoint
ALTER TABLE "domain_order" ADD COLUMN "hosted_invoice_url" text;--> statement-breakpoint
ALTER TABLE "domain_order" ADD COLUMN "credit_note_id" text;--> statement-breakpoint
ALTER TABLE "domain_order" ADD COLUMN "registrar_transfer_id" text;--> statement-breakpoint
ALTER TABLE "domain_order" ADD COLUMN "transfer_checked_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "one_off_invoice" ADD CONSTRAINT "one_off_invoice_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "one_off_invoice_workspace_idx" ON "one_off_invoice" USING btree ("workspace_id","created_at");--> statement-breakpoint
ALTER TABLE "domain_order" DROP COLUMN "payment_intent_id";--> statement-breakpoint
ALTER TABLE "domain_order" DROP COLUMN "refund_id";