CREATE SEQUENCE "secrets"."item_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1;--> statement-breakpoint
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
ALTER TABLE "secrets"."project" ALTER COLUMN "workspace_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "secrets"."project" ALTER COLUMN "wrapped_key" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "secrets"."project" ADD COLUMN "kind" text DEFAULT 'team' NOT NULL;--> statement-breakpoint
ALTER TABLE "secrets"."project" ADD COLUMN "owner_id" uuid;--> statement-breakpoint
ALTER TABLE "secrets"."project" ADD COLUMN "key_version" integer;--> statement-breakpoint
ALTER TABLE "secrets"."project" ADD COLUMN "rotate_due" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "secrets"."item" ADD CONSTRAINT "item_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "secrets"."project"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "secrets"."item_version" ADD CONSTRAINT "item_version_item_id_item_id_fk" FOREIGN KEY ("item_id") REFERENCES "secrets"."item"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "secrets"."vault_key" ADD CONSTRAINT "vault_key_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "secrets"."project"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "secrets"."vault_key_grant" ADD CONSTRAINT "vault_key_grant_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "secrets"."project"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "item_project_id_seq_index" ON "secrets"."item" USING btree ("project_id","seq");--> statement-breakpoint
CREATE INDEX "vault_key_grant_user_id_index" ON "secrets"."vault_key_grant" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "project_one_personal" ON "secrets"."project" USING btree ("owner_id") WHERE "secrets"."project"."kind" = 'personal';--> statement-breakpoint
ALTER TABLE "secrets"."project" ADD CONSTRAINT "project_kind_owner" CHECK (("secrets"."project"."kind" = 'team' and "secrets"."project"."workspace_id" is not null) or ("secrets"."project"."kind" = 'personal' and "secrets"."project"."owner_id" is not null and "secrets"."project"."workspace_id" is null));