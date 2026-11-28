CREATE TABLE "operation_plan_step" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"plan_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"key" text NOT NULL,
	"operation" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"input" jsonb,
	"result" jsonb,
	"error" text,
	"started_at" timestamp with time zone,
	"finished_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "operation_action" ADD COLUMN "step_position" integer;--> statement-breakpoint
ALTER TABLE "operation_plan_step" ADD CONSTRAINT "operation_plan_step_plan_id_operation_plan_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."operation_plan"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "operation_plan_step_position_idx" ON "operation_plan_step" USING btree ("plan_id","position");