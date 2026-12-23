CREATE SCHEMA "secrets";
--> statement-breakpoint
CREATE SEQUENCE "secrets"."item_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1;--> statement-breakpoint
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
	"item_id" uuid NOT NULL,
	"dismissed_by" uuid NOT NULL,
	"dismissed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "rotation_dismissal_access_id_item_id_pk" PRIMARY KEY("access_id","item_id")
);
--> statement-breakpoint
CREATE TABLE "secrets"."activity" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"project_id" uuid,
	"item_id" uuid,
	"actor_id" uuid,
	"subject_id" uuid,
	"action" text NOT NULL,
	"label" text,
	"ip" text,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "secrets"."device" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"device_id" text NOT NULL,
	"name" text NOT NULL,
	"platform" text NOT NULL,
	"device_public" text NOT NULL,
	"token_id" text,
	"pair_box" text,
	"pair_box_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "secrets"."e2e_account" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"salt" text NOT NULL,
	"enc_public" text NOT NULL,
	"sig_public" text NOT NULL,
	"key_bundle_sig" text NOT NULL,
	"keyset" text NOT NULL,
	"recovery_keyset" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "secrets"."item" (
	"id" uuid PRIMARY KEY NOT NULL,
	"project_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"key_version" integer NOT NULL,
	"blob" text NOT NULL,
	"source" text NOT NULL,
	"seq" bigint NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"value_changed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "secrets"."item_version" (
	"item_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"key_version" integer NOT NULL,
	"blob" text NOT NULL,
	"source" text NOT NULL,
	"deleted" boolean NOT NULL,
	"value_changed" boolean NOT NULL,
	"updated_by" uuid NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "item_version_item_id_version_pk" PRIMARY KEY("item_id","version")
);
--> statement-breakpoint
CREATE TABLE "secrets"."vault_key" (
	"project_id" uuid NOT NULL,
	"key_version" integer NOT NULL,
	"inbox_public" text NOT NULL,
	"inbox_private" text NOT NULL,
	"previous_key" text,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "vault_key_project_id_key_version_pk" PRIMARY KEY("project_id","key_version")
);
--> statement-breakpoint
CREATE TABLE "secrets"."vault_key_grant" (
	"project_id" uuid NOT NULL,
	"key_version" integer NOT NULL,
	"user_id" uuid NOT NULL,
	"sealed" text NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "vault_key_grant_project_id_key_version_user_id_pk" PRIMARY KEY("project_id","key_version","user_id")
);
--> statement-breakpoint
CREATE TABLE "secrets"."project" (
	"id" uuid PRIMARY KEY NOT NULL,
	"kind" text DEFAULT 'team' NOT NULL,
	"workspace_id" uuid,
	"owner_id" uuid,
	"name" text NOT NULL,
	"key_version" integer DEFAULT 1 NOT NULL,
	"rotate_due" boolean DEFAULT false NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "project_kind_owner" CHECK (("secrets"."project"."kind" = 'team' and "secrets"."project"."workspace_id" is not null) or ("secrets"."project"."kind" = 'personal' and "secrets"."project"."owner_id" is not null and "secrets"."project"."workspace_id" is null))
);
--> statement-breakpoint
CREATE TABLE "secrets"."share" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" uuid,
	"project_id" uuid NOT NULL,
	"item_id" uuid NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"views_left" integer NOT NULL,
	"sealed" text
);
--> statement-breakpoint
ALTER TABLE "secrets"."project_access" ADD CONSTRAINT "project_access_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "secrets"."project"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "secrets"."rotation_dismissal" ADD CONSTRAINT "rotation_dismissal_access_id_project_access_id_fk" FOREIGN KEY ("access_id") REFERENCES "secrets"."project_access"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "secrets"."rotation_dismissal" ADD CONSTRAINT "rotation_dismissal_item_id_item_id_fk" FOREIGN KEY ("item_id") REFERENCES "secrets"."item"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "secrets"."item" ADD CONSTRAINT "item_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "secrets"."project"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "secrets"."item_version" ADD CONSTRAINT "item_version_item_id_item_id_fk" FOREIGN KEY ("item_id") REFERENCES "secrets"."item"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "secrets"."vault_key" ADD CONSTRAINT "vault_key_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "secrets"."project"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "secrets"."vault_key_grant" ADD CONSTRAINT "vault_key_grant_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "secrets"."project"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "project_access_active" ON "secrets"."project_access" USING btree ("project_id","user_id") WHERE "secrets"."project_access"."revoked_at" is null;--> statement-breakpoint
CREATE INDEX "project_access_user_id_index" ON "secrets"."project_access" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "activity_workspace_id_at_index" ON "secrets"."activity" USING btree ("workspace_id","at");--> statement-breakpoint
CREATE INDEX "activity_item_id_index" ON "secrets"."activity" USING btree ("item_id");--> statement-breakpoint
CREATE INDEX "activity_actor_id_index" ON "secrets"."activity" USING btree ("actor_id");--> statement-breakpoint
CREATE UNIQUE INDEX "device_user_id_device_id_index" ON "secrets"."device" USING btree ("user_id","device_id");--> statement-breakpoint
CREATE INDEX "device_token_id_index" ON "secrets"."device" USING btree ("token_id");--> statement-breakpoint
CREATE INDEX "item_project_id_seq_index" ON "secrets"."item" USING btree ("project_id","seq");--> statement-breakpoint
CREATE INDEX "vault_key_grant_user_id_index" ON "secrets"."vault_key_grant" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "project_workspace_id_index" ON "secrets"."project" USING btree ("workspace_id");--> statement-breakpoint
CREATE UNIQUE INDEX "project_one_personal" ON "secrets"."project" USING btree ("owner_id") WHERE "secrets"."project"."kind" = 'personal';