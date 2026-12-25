CREATE TABLE "chat"."push_device" (
	"token" text PRIMARY KEY NOT NULL,
	"workspace_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"api_token_id" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "push_device_workspace_id_user_id_index" ON "chat"."push_device" USING btree ("workspace_id","user_id");