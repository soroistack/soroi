CREATE TABLE "key_comment" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"key_id" uuid NOT NULL,
	"body" text NOT NULL,
	"source" "change_source" NOT NULL,
	"author_id" text,
	"token_name" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "key_location" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"key_id" uuid NOT NULL,
	"url" text NOT NULL,
	"title" text DEFAULT '' NOT NULL,
	"steps" text DEFAULT '' NOT NULL,
	"seen_at" timestamp with time zone,
	"seen_by_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "key_location_keyId_url_unique" UNIQUE("key_id","url")
);
--> statement-breakpoint
ALTER TABLE "key_comment" ADD CONSTRAINT "key_comment_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."project"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "key_comment" ADD CONSTRAINT "key_comment_key_id_translation_key_id_fk" FOREIGN KEY ("key_id") REFERENCES "public"."translation_key"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "key_comment" ADD CONSTRAINT "key_comment_author_id_user_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "key_location" ADD CONSTRAINT "key_location_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."project"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "key_location" ADD CONSTRAINT "key_location_key_id_translation_key_id_fk" FOREIGN KEY ("key_id") REFERENCES "public"."translation_key"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "key_location" ADD CONSTRAINT "key_location_seen_by_id_user_id_fk" FOREIGN KEY ("seen_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "key_comment_key_id_created_at_index" ON "key_comment" USING btree ("key_id","created_at");--> statement-breakpoint
CREATE INDEX "key_location_project_id_index" ON "key_location" USING btree ("project_id");