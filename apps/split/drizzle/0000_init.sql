CREATE SCHEMA "split";
--> statement-breakpoint
CREATE TABLE "split"."entry" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"group_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"amount" bigint NOT NULL,
	"day" date NOT NULL,
	"split_mode" text NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"created_by" uuid NOT NULL,
	"updated_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "split"."share" (
	"entry_id" uuid NOT NULL,
	"person_id" uuid NOT NULL,
	"paid" bigint DEFAULT 0 NOT NULL,
	"owed" bigint DEFAULT 0 NOT NULL,
	"weight" double precision,
	CONSTRAINT "share_entry_id_person_id_pk" PRIMARY KEY("entry_id","person_id")
);
--> statement-breakpoint
CREATE TABLE "split"."group" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"name" text NOT NULL,
	"currency" text NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "split"."person" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"group_id" uuid NOT NULL,
	"name" text NOT NULL,
	"user_id" uuid,
	"position" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "split"."entry" ADD CONSTRAINT "entry_group_id_group_id_fk" FOREIGN KEY ("group_id") REFERENCES "split"."group"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "split"."share" ADD CONSTRAINT "share_entry_id_entry_id_fk" FOREIGN KEY ("entry_id") REFERENCES "split"."entry"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "split"."share" ADD CONSTRAINT "share_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "split"."person"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "split"."person" ADD CONSTRAINT "person_group_id_group_id_fk" FOREIGN KEY ("group_id") REFERENCES "split"."group"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "entry_group_id_day_index" ON "split"."entry" USING btree ("group_id","day");--> statement-breakpoint
CREATE INDEX "share_person_id_index" ON "split"."share" USING btree ("person_id");--> statement-breakpoint
CREATE INDEX "group_workspace_id_updated_at_index" ON "split"."group" USING btree ("workspace_id","updated_at");--> statement-breakpoint
CREATE INDEX "person_group_id_position_index" ON "split"."person" USING btree ("group_id","position");--> statement-breakpoint
CREATE UNIQUE INDEX "person_group_id_user_id_index" ON "split"."person" USING btree ("group_id","user_id") WHERE "split"."person"."user_id" is not null;