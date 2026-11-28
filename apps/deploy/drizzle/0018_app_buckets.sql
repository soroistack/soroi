CREATE TABLE "app_bucket" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"app_id" uuid NOT NULL,
	"bucket_id" uuid NOT NULL,
	"prefix" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bucket" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"name" text NOT NULL,
	"location" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "app_bucket" ADD CONSTRAINT "app_bucket_app_id_app_id_fk" FOREIGN KEY ("app_id") REFERENCES "public"."app"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_bucket" ADD CONSTRAINT "app_bucket_bucket_id_bucket_id_fk" FOREIGN KEY ("bucket_id") REFERENCES "public"."bucket"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bucket" ADD CONSTRAINT "bucket_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "app_bucket_app_idx" ON "app_bucket" USING btree ("app_id");--> statement-breakpoint
CREATE INDEX "app_bucket_bucket_idx" ON "app_bucket" USING btree ("bucket_id");--> statement-breakpoint
CREATE UNIQUE INDEX "bucket_name_idx" ON "bucket" USING btree ("name");--> statement-breakpoint
CREATE INDEX "bucket_workspace_idx" ON "bucket" USING btree ("workspace_id");