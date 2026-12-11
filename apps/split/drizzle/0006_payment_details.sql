CREATE TABLE "split"."details_request" (
	"group_id" uuid NOT NULL,
	"from_user_id" uuid NOT NULL,
	"to_user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "details_request_group_id_from_user_id_to_user_id_pk" PRIMARY KEY("group_id","from_user_id","to_user_id")
);
--> statement-breakpoint
CREATE TABLE "split"."group_method" (
	"group_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"method_id" uuid NOT NULL,
	CONSTRAINT "group_method_group_id_user_id_pk" PRIMARY KEY("group_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "split"."payment_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"text" text NOT NULL,
	"via" text,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "split"."payment_method" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"value" text NOT NULL,
	"holder" text DEFAULT '' NOT NULL,
	"is_default" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "split"."entry" ADD COLUMN "confirmed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "split"."entry" ADD COLUMN "confirmed_by" uuid;--> statement-breakpoint
ALTER TABLE "split"."details_request" ADD CONSTRAINT "details_request_group_id_group_id_fk" FOREIGN KEY ("group_id") REFERENCES "split"."group"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "split"."group_method" ADD CONSTRAINT "group_method_group_id_group_id_fk" FOREIGN KEY ("group_id") REFERENCES "split"."group"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "split"."group_method" ADD CONSTRAINT "group_method_method_id_payment_method_id_fk" FOREIGN KEY ("method_id") REFERENCES "split"."payment_method"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "details_request_to_user_id_index" ON "split"."details_request" USING btree ("to_user_id");--> statement-breakpoint
CREATE INDEX "payment_log_user_id_created_at_index" ON "split"."payment_log" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "payment_method_user_id_index" ON "split"."payment_method" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "payment_method_one_default" ON "split"."payment_method" USING btree ("user_id") WHERE "split"."payment_method"."is_default";