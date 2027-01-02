ALTER TABLE "secrets"."device" ADD COLUMN "hybrid" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "secrets"."e2e_account" ADD COLUMN "kem_public" text;--> statement-breakpoint
ALTER TABLE "secrets"."e2e_account" ADD COLUMN "kem_sig" text;--> statement-breakpoint
ALTER TABLE "secrets"."vault_key" ADD COLUMN "inbox_kem_public" text;