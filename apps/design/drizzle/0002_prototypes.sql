CREATE TABLE "design"."guest" (
	"prototype_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"access" text NOT NULL,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "guest_prototype_id_user_id_pk" PRIMARY KEY("prototype_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "design"."option" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"prototype_id" uuid NOT NULL,
	"name" text NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"html" text NOT NULL,
	"position" integer NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"updated_by" uuid NOT NULL,
	"updated_via" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "design"."prototype" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"title" text NOT NULL,
	"brief" text DEFAULT '' NOT NULL,
	"version" integer DEFAULT 0 NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "design"."share" (
	"token" text PRIMARY KEY NOT NULL,
	"prototype_id" uuid NOT NULL,
	"access" text NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "share_prototypeId_access_unique" UNIQUE("prototype_id","access")
);
--> statement-breakpoint
ALTER TABLE "design"."guest" ADD CONSTRAINT "guest_prototype_id_prototype_id_fk" FOREIGN KEY ("prototype_id") REFERENCES "design"."prototype"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "design"."option" ADD CONSTRAINT "option_prototype_id_prototype_id_fk" FOREIGN KEY ("prototype_id") REFERENCES "design"."prototype"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "design"."share" ADD CONSTRAINT "share_prototype_id_prototype_id_fk" FOREIGN KEY ("prototype_id") REFERENCES "design"."prototype"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "guest_user_idx" ON "design"."guest" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "option_prototype_idx" ON "design"."option" USING btree ("prototype_id");