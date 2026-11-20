CREATE TABLE "server_stock_wait" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"operation" text NOT NULL,
	"input" jsonb NOT NULL,
	"server_type" text NOT NULL,
	"location" text NOT NULL,
	"label" text NOT NULL,
	"status" text NOT NULL,
	"server_id" uuid,
	"plan_id" uuid,
	"start_after_resize" boolean DEFAULT false NOT NULL,
	"error" text,
	"step_started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "server_stock_wait" ADD CONSTRAINT "server_stock_wait_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "server_stock_wait" ADD CONSTRAINT "server_stock_wait_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "server_stock_wait" ADD CONSTRAINT "server_stock_wait_server_id_cloud_resource_id_fk" FOREIGN KEY ("server_id") REFERENCES "public"."cloud_resource"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "server_stock_wait" ADD CONSTRAINT "server_stock_wait_plan_id_operation_plan_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."operation_plan"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "server_stock_wait_workspace_idx" ON "server_stock_wait" USING btree ("workspace_id","created_at");--> statement-breakpoint
CREATE INDEX "server_stock_wait_status_idx" ON "server_stock_wait" USING btree ("status");