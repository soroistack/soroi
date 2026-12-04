-- Production creates the extension as a superuser in ops/launch/roles.sql, so this line does nothing there.
CREATE EXTENSION IF NOT EXISTS pg_trgm;
--> statement-breakpoint
CREATE SCHEMA "map";
--> statement-breakpoint
CREATE TABLE "map"."place" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"kind" text NOT NULL,
	"address" text DEFAULT '' NOT NULL,
	"area" text DEFAULT '' NOT NULL,
	"lng" double precision NOT NULL,
	"lat" double precision NOT NULL,
	"rank" integer NOT NULL,
	"search" text NOT NULL
);
--> statement-breakpoint
CREATE INDEX "place_search_trgm" ON "map"."place" USING gin ("search" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "place_lat_lng" ON "map"."place" USING btree ("lat","lng");