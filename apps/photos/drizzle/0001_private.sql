CREATE TABLE "photos"."private_vault" (
	"workspace_id" uuid NOT NULL,
	"owner_id" uuid NOT NULL,
	"password_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "private_vault_workspace_id_owner_id_pk" PRIMARY KEY("workspace_id","owner_id")
);
--> statement-breakpoint
ALTER TABLE "photos"."media" ADD COLUMN "locked" boolean DEFAULT false NOT NULL;