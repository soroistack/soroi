CREATE TABLE "posts"."design_step" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"design_id" uuid NOT NULL,
	"stack" text NOT NULL,
	"seq" bigint GENERATED ALWAYS AS IDENTITY (sequence name "posts"."design_step_seq_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"spec" jsonb NOT NULL,
	"copy_id" uuid,
	"copy" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "posts"."design_step" ADD CONSTRAINT "design_step_design_id_design_id_fk" FOREIGN KEY ("design_id") REFERENCES "posts"."design"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "posts"."design_step" ADD CONSTRAINT "design_step_copy_id_copy_id_fk" FOREIGN KEY ("copy_id") REFERENCES "posts"."copy"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "design_step_design_id_stack_seq_index" ON "posts"."design_step" USING btree ("design_id","stack","seq");