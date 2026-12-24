CREATE TABLE "chat"."personal_block" (
	"user_id" uuid NOT NULL,
	"blocked_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "personal_block_user_id_blocked_id_pk" PRIMARY KEY("user_id","blocked_id")
);
--> statement-breakpoint
CREATE TABLE "chat"."personal_invite" (
	"channel_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"invited_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"declined_at" timestamp with time zone,
	CONSTRAINT "personal_invite_channel_id_user_id_pk" PRIMARY KEY("channel_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "chat"."personal_link" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "personal_link_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "chat"."personal_request" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"from_user_id" uuid NOT NULL,
	"email" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"accepted_at" timestamp with time zone,
	"channel_id" uuid,
	"declined_at" timestamp with time zone,
	"withdrawn_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "chat"."message" ADD COLUMN "reply_to_id" uuid;--> statement-breakpoint
ALTER TABLE "chat"."personal_invite" ADD CONSTRAINT "personal_invite_channel_id_channel_id_fk" FOREIGN KEY ("channel_id") REFERENCES "chat"."channel"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat"."personal_request" ADD CONSTRAINT "personal_request_channel_id_channel_id_fk" FOREIGN KEY ("channel_id") REFERENCES "chat"."channel"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "personal_invite_user_id_index" ON "chat"."personal_invite" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "personal_request_from_user_id_email_index" ON "chat"."personal_request" USING btree ("from_user_id","email");--> statement-breakpoint
CREATE INDEX "personal_request_email_index" ON "chat"."personal_request" USING btree ("email");--> statement-breakpoint
ALTER TABLE "chat"."channel" ADD CONSTRAINT "channel_kind_fits_space" CHECK (case when "chat"."channel"."workspace_id" = '00000000-0000-0000-0000-000000000000' then "chat"."channel"."kind" in ('direct', 'group') else "chat"."channel"."kind" in ('channel', 'direct') end);