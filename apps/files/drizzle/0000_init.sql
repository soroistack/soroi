CREATE SCHEMA "files";
--> statement-breakpoint
CREATE TABLE "files"."node" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"owner_id" uuid NOT NULL,
	"parent_id" uuid,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"mime" text DEFAULT '' NOT NULL,
	"size" bigint DEFAULT 0 NOT NULL,
	"blob_key" text,
	"created_by" uuid NOT NULL,
	"updated_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"trashed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "files"."share" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"node_id" uuid NOT NULL,
	"workspace_id" uuid NOT NULL,
	"user_id" uuid,
	"token" text,
	"role" text NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "share_token_unique" UNIQUE("token")
);
--> statement-breakpoint
ALTER TABLE "files"."node" ADD CONSTRAINT "node_parent_id_node_id_fk" FOREIGN KEY ("parent_id") REFERENCES "files"."node"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "files"."share" ADD CONSTRAINT "share_node_id_node_id_fk" FOREIGN KEY ("node_id") REFERENCES "files"."node"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "node_workspace_id_owner_id_parent_id_index" ON "files"."node" USING btree ("workspace_id","owner_id","parent_id");--> statement-breakpoint
CREATE INDEX "node_parent_id_index" ON "files"."node" USING btree ("parent_id");--> statement-breakpoint
CREATE INDEX "node_trashed_at_index" ON "files"."node" USING btree ("trashed_at");--> statement-breakpoint
CREATE UNIQUE INDEX "share_member" ON "files"."share" USING btree ("node_id","user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "share_link" ON "files"."share" USING btree ("node_id") WHERE "files"."share"."token" is not null;--> statement-breakpoint
CREATE INDEX "share_user_id_index" ON "files"."share" USING btree ("user_id");