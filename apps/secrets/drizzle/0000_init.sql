CREATE SCHEMA "secrets";
--> statement-breakpoint
CREATE TABLE "secrets"."project_access" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"can_edit" boolean DEFAULT false NOT NULL,
	"granted_by" uuid NOT NULL,
	"granted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_by" uuid,
	"revoked_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "secrets"."rotation_dismissal" (
	"access_id" uuid NOT NULL,
	"secret_id" uuid NOT NULL,
	"dismissed_by" uuid NOT NULL,
	"dismissed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "rotation_dismissal_access_id_secret_id_pk" PRIMARY KEY("access_id","secret_id")
);
--> statement-breakpoint
CREATE TABLE "secrets"."activity" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"project_id" uuid,
	"secret_id" uuid,
	"actor_id" uuid,
	"subject_id" uuid,
	"action" text NOT NULL,
	"label" text,
	"ip" text,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "secrets"."project" (
	"id" uuid PRIMARY KEY NOT NULL,
	"workspace_id" uuid NOT NULL,
	"name" text NOT NULL,
	"wrapped_key" text NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "secrets"."secret" (
	"id" uuid PRIMARY KEY NOT NULL,
	"project_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"url" text,
	"username" text,
	"sealed" text NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"value_changed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "secrets"."share" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"secret_id" uuid,
	"label" text NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"views_left" integer NOT NULL,
	"sealed" text
);
--> statement-breakpoint
ALTER TABLE "secrets"."project_access" ADD CONSTRAINT "project_access_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "secrets"."project"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "secrets"."rotation_dismissal" ADD CONSTRAINT "rotation_dismissal_access_id_project_access_id_fk" FOREIGN KEY ("access_id") REFERENCES "secrets"."project_access"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "secrets"."rotation_dismissal" ADD CONSTRAINT "rotation_dismissal_secret_id_secret_id_fk" FOREIGN KEY ("secret_id") REFERENCES "secrets"."secret"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "secrets"."secret" ADD CONSTRAINT "secret_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "secrets"."project"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "secrets"."share" ADD CONSTRAINT "share_secret_id_secret_id_fk" FOREIGN KEY ("secret_id") REFERENCES "secrets"."secret"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "project_access_active" ON "secrets"."project_access" USING btree ("project_id","user_id") WHERE "secrets"."project_access"."revoked_at" is null;--> statement-breakpoint
CREATE INDEX "project_access_user_id_index" ON "secrets"."project_access" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "activity_workspace_id_at_index" ON "secrets"."activity" USING btree ("workspace_id","at");--> statement-breakpoint
CREATE INDEX "activity_secret_id_index" ON "secrets"."activity" USING btree ("secret_id");--> statement-breakpoint
CREATE INDEX "activity_actor_id_index" ON "secrets"."activity" USING btree ("actor_id");--> statement-breakpoint
CREATE INDEX "project_workspace_id_index" ON "secrets"."project" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "secret_project_id_index" ON "secrets"."secret" USING btree ("project_id");