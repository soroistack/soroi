CREATE TABLE "patch_event" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"key" text NOT NULL,
	"kind" text NOT NULL,
	"mode" text NOT NULL,
	"status" text NOT NULL,
	"app_server_id" uuid,
	"server_resource_id" uuid,
	"app_id" uuid,
	"deployment_id" uuid,
	"target" text,
	"summary" text NOT NULL,
	"packages" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "patch_event_key_unique" UNIQUE("key")
);
--> statement-breakpoint
CREATE TABLE "release_line" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product" text NOT NULL,
	"name" text NOT NULL,
	"latest" text,
	"latest_date" text,
	"eol" boolean NOT NULL,
	"checked_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "deployment" ADD COLUMN "build_kind" text;--> statement-breakpoint
ALTER TABLE "deployment" ADD COLUMN "runtimes" jsonb;--> statement-breakpoint
ALTER TABLE "patch_event" ADD CONSTRAINT "patch_event_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "patch_event" ADD CONSTRAINT "patch_event_app_server_id_app_server_id_fk" FOREIGN KEY ("app_server_id") REFERENCES "public"."app_server"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "patch_event" ADD CONSTRAINT "patch_event_server_resource_id_cloud_resource_id_fk" FOREIGN KEY ("server_resource_id") REFERENCES "public"."cloud_resource"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "patch_event" ADD CONSTRAINT "patch_event_app_id_app_id_fk" FOREIGN KEY ("app_id") REFERENCES "public"."app"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "patch_event_workspace_idx" ON "patch_event" USING btree ("workspace_id","at");--> statement-breakpoint
CREATE INDEX "patch_event_app_idx" ON "patch_event" USING btree ("app_id");--> statement-breakpoint
CREATE UNIQUE INDEX "release_line_product_idx" ON "release_line" USING btree ("product","name");