CREATE TABLE "ads"."google_login" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"email" text NOT NULL,
	"refresh_token" text NOT NULL,
	"lost_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "ads"."account" ADD COLUMN "google_login_id" uuid;--> statement-breakpoint
ALTER TABLE "ads"."account" ADD COLUMN "login_customer_id" text;--> statement-breakpoint
CREATE UNIQUE INDEX "google_login_workspace_id_email_index" ON "ads"."google_login" USING btree ("workspace_id","email");--> statement-breakpoint
ALTER TABLE "ads"."account" ADD CONSTRAINT "account_google_login_id_google_login_id_fk" FOREIGN KEY ("google_login_id") REFERENCES "ads"."google_login"("id") ON DELETE no action ON UPDATE no action;