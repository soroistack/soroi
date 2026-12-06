CREATE TABLE "secrets"."device" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"device_id" text NOT NULL,
	"name" text NOT NULL,
	"platform" text NOT NULL,
	"device_public" text NOT NULL,
	"token_id" text,
	"pair_box" text,
	"pair_box_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone
);
--> statement-breakpoint
CREATE UNIQUE INDEX "device_user_id_device_id_index" ON "secrets"."device" USING btree ("user_id","device_id");--> statement-breakpoint
CREATE INDEX "device_token_id_index" ON "secrets"."device" USING btree ("token_id");