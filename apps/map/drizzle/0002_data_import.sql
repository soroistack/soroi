CREATE TABLE "map"."data_import" (
	"name" text PRIMARY KEY NOT NULL,
	"stamp" text NOT NULL,
	"imported_at" timestamp with time zone DEFAULT now() NOT NULL
);
