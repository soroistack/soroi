CREATE TABLE "server_type_stock" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"server_type" text NOT NULL,
	"location" text NOT NULL,
	"available" boolean NOT NULL,
	"last_available_at" timestamp with time zone,
	"last_available_since" timestamp with time zone,
	"first_checked_at" timestamp with time zone NOT NULL,
	"checked_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "server_type_stock_type_location_idx" ON "server_type_stock" USING btree ("server_type","location");