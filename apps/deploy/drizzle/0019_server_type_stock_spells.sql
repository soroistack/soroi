CREATE TABLE "server_type_stock_spell" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"server_type" text NOT NULL,
	"location" text NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"ended_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "server_type_stock_spell_type_location_idx" ON "server_type_stock_spell" USING btree ("server_type","location","started_at");--> statement-breakpoint
CREATE UNIQUE INDEX "server_type_stock_spell_open_idx" ON "server_type_stock_spell" USING btree ("server_type","location") WHERE "server_type_stock_spell"."ended_at" is null;