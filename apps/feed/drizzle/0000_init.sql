CREATE SCHEMA "feed";
--> statement-breakpoint
CREATE TABLE "feed"."group" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"created_by" uuid NOT NULL,
	"invite_token" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "group_inviteToken_unique" UNIQUE("invite_token")
);
--> statement-breakpoint
CREATE TABLE "feed"."member" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"group_id" uuid NOT NULL,
	"user_id" uuid,
	"email" text,
	"role" text DEFAULT 'member' NOT NULL,
	"added_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "feed"."link" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"url" text NOT NULL,
	"provider" text NOT NULL,
	"title" text,
	"description" text,
	"site_name" text,
	"author" text,
	"image_width" integer,
	"image_height" integer,
	"is_video" boolean DEFAULT false NOT NULL,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "link_url_unique" UNIQUE("url")
);
--> statement-breakpoint
CREATE TABLE "feed"."media" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"post_id" uuid,
	"kind" text NOT NULL,
	"mime" text NOT NULL,
	"width" integer NOT NULL,
	"height" integer NOT NULL,
	"bytes" integer NOT NULL,
	"animated" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "feed"."comment" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"post_id" uuid NOT NULL,
	"author_id" uuid NOT NULL,
	"text" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "feed"."post" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"author_id" uuid NOT NULL,
	"text" text DEFAULT '' NOT NULL,
	"link_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "feed"."post_group" (
	"post_id" uuid NOT NULL,
	"group_id" uuid NOT NULL,
	CONSTRAINT "post_group_post_id_group_id_pk" PRIMARY KEY("post_id","group_id")
);
--> statement-breakpoint
CREATE TABLE "feed"."reaction" (
	"post_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"emoji" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reaction_post_id_user_id_emoji_pk" PRIMARY KEY("post_id","user_id","emoji")
);
--> statement-breakpoint
ALTER TABLE "feed"."member" ADD CONSTRAINT "member_group_id_group_id_fk" FOREIGN KEY ("group_id") REFERENCES "feed"."group"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feed"."media" ADD CONSTRAINT "media_post_id_post_id_fk" FOREIGN KEY ("post_id") REFERENCES "feed"."post"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feed"."comment" ADD CONSTRAINT "comment_post_id_post_id_fk" FOREIGN KEY ("post_id") REFERENCES "feed"."post"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feed"."post" ADD CONSTRAINT "post_link_id_link_id_fk" FOREIGN KEY ("link_id") REFERENCES "feed"."link"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feed"."post_group" ADD CONSTRAINT "post_group_post_id_post_id_fk" FOREIGN KEY ("post_id") REFERENCES "feed"."post"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feed"."post_group" ADD CONSTRAINT "post_group_group_id_group_id_fk" FOREIGN KEY ("group_id") REFERENCES "feed"."group"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feed"."reaction" ADD CONSTRAINT "reaction_post_id_post_id_fk" FOREIGN KEY ("post_id") REFERENCES "feed"."post"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "member_group_id_index" ON "feed"."member" USING btree ("group_id");--> statement-breakpoint
CREATE INDEX "member_user_id_index" ON "feed"."member" USING btree ("user_id") WHERE "feed"."member"."user_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "member_group_id_user_id_index" ON "feed"."member" USING btree ("group_id","user_id") WHERE "feed"."member"."user_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "member_group_id_email_index" ON "feed"."member" USING btree ("group_id","email") WHERE "feed"."member"."email" is not null;--> statement-breakpoint
CREATE INDEX "media_post_id_index" ON "feed"."media" USING btree ("post_id");--> statement-breakpoint
CREATE INDEX "media_owner_id_index" ON "feed"."media" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "comment_post_id_created_at_index" ON "feed"."comment" USING btree ("post_id","created_at");--> statement-breakpoint
CREATE INDEX "post_created_at_id_index" ON "feed"."post" USING btree ("created_at","id");--> statement-breakpoint
CREATE INDEX "post_author_id_index" ON "feed"."post" USING btree ("author_id");--> statement-breakpoint
CREATE INDEX "post_group_group_id_index" ON "feed"."post_group" USING btree ("group_id");