CREATE TABLE "design"."component" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"prototype_id" uuid NOT NULL,
	"name" text NOT NULL,
	"code" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "component_prototypeId_name_unique" UNIQUE("prototype_id","name")
);
--> statement-breakpoint
ALTER TABLE "design"."option" ADD COLUMN "section" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "design"."option" ADD COLUMN "width" integer DEFAULT 1440 NOT NULL;--> statement-breakpoint
ALTER TABLE "design"."option" ADD COLUMN "height" integer;--> statement-breakpoint
ALTER TABLE "design"."prototype" ADD COLUMN "styles" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "design"."prototype" ADD COLUMN "components_version" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "design"."component" ADD CONSTRAINT "component_prototype_id_prototype_id_fk" FOREIGN KEY ("prototype_id") REFERENCES "design"."prototype"("id") ON DELETE cascade ON UPDATE no action;