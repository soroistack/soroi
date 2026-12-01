CREATE SCHEMA "marketing";
--> statement-breakpoint
CREATE TABLE "marketing"."language" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"name" text NOT NULL,
	"colors" jsonb NOT NULL,
	"headline_font" text NOT NULL,
	"body_font" text NOT NULL,
	"radius" integer NOT NULL,
	"footer" text DEFAULT '' NOT NULL,
	"voice" text DEFAULT '' NOT NULL,
	"rules" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "marketing"."api_token" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"workspace_id" uuid NOT NULL,
	"name" text NOT NULL,
	"token_hash" text NOT NULL,
	"prefix" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_used_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "api_token_tokenHash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "marketing"."copy" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"post_id" uuid NOT NULL,
	"headline" text NOT NULL,
	"body" text DEFAULT '' NOT NULL,
	"cta" text NOT NULL,
	"kicker" text DEFAULT '' NOT NULL,
	"points" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "marketing"."design" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"post_id" uuid NOT NULL,
	"parent_id" uuid,
	"round" integer NOT NULL,
	"spec" jsonb NOT NULL,
	"instruction" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "marketing"."post" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"title" text NOT NULL,
	"brand" text DEFAULT '' NOT NULL,
	"brief" text DEFAULT '' NOT NULL,
	"link" text DEFAULT '' NOT NULL,
	"language_id" uuid,
	"picked_design_id" uuid,
	"picked_copy_id" uuid,
	"request" jsonb,
	"requested_at" timestamp with time zone,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "marketing"."copy" ADD CONSTRAINT "copy_post_id_post_id_fk" FOREIGN KEY ("post_id") REFERENCES "marketing"."post"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "marketing"."design" ADD CONSTRAINT "design_post_id_post_id_fk" FOREIGN KEY ("post_id") REFERENCES "marketing"."post"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "language_workspace_id_index" ON "marketing"."language" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "copy_post_id_index" ON "marketing"."copy" USING btree ("post_id");--> statement-breakpoint
CREATE INDEX "design_post_id_round_index" ON "marketing"."design" USING btree ("post_id","round");--> statement-breakpoint
CREATE INDEX "post_workspace_id_updated_at_index" ON "marketing"."post" USING btree ("workspace_id","updated_at");