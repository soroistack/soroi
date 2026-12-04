CREATE TABLE "calendar"."holiday" (
	"country" text NOT NULL,
	"date" text NOT NULL,
	"name" text NOT NULL,
	"local_name" text NOT NULL,
	CONSTRAINT "holiday_country_date_name_pk" PRIMARY KEY("country","date","name")
);
--> statement-breakpoint
CREATE TABLE "calendar"."holiday_year" (
	"country" text NOT NULL,
	"year" integer NOT NULL,
	"fetched_at" timestamp with time zone NOT NULL,
	CONSTRAINT "holiday_year_country_year_pk" PRIMARY KEY("country","year")
);
--> statement-breakpoint
ALTER TABLE "calendar"."viewer" ADD COLUMN "holiday_country" text;--> statement-breakpoint
ALTER TABLE "calendar"."viewer" ADD COLUMN "holidays_active" boolean DEFAULT true NOT NULL;