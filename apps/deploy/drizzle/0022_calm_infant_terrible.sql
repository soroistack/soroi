CREATE TABLE "app_log_batch" (
	"id" uuid PRIMARY KEY NOT NULL,
	"app_id" uuid NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app_log_line" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "app_log_line_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"app_id" uuid NOT NULL,
	"deployment_id" uuid,
	"at" timestamp with time zone NOT NULL,
	"stream" text NOT NULL,
	"level" text,
	"text" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "app_log_batch" ADD CONSTRAINT "app_log_batch_app_id_app_id_fk" FOREIGN KEY ("app_id") REFERENCES "public"."app"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_log_line" ADD CONSTRAINT "app_log_line_app_id_app_id_fk" FOREIGN KEY ("app_id") REFERENCES "public"."app"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_log_line" ADD CONSTRAINT "app_log_line_deployment_id_deployment_id_fk" FOREIGN KEY ("deployment_id") REFERENCES "public"."deployment"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "app_log_batch_received_idx" ON "app_log_batch" USING btree ("received_at");--> statement-breakpoint
CREATE INDEX "app_log_line_app_idx" ON "app_log_line" USING btree ("app_id","id");--> statement-breakpoint
CREATE INDEX "app_log_line_at_idx" ON "app_log_line" USING btree ("at");