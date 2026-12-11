CREATE SCHEMA "sign";
--> statement-breakpoint
CREATE TABLE "sign"."document" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" text NOT NULL,
	"owner_id" text NOT NULL,
	"title" text NOT NULL,
	"file_name" text NOT NULL,
	"mime" text NOT NULL,
	"size" integer NOT NULL,
	"sha256" text NOT NULL,
	"blob_key" text NOT NULL,
	"source" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	"sent_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "sign"."signer" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"document_id" uuid NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"token" text NOT NULL,
	"invited_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"signed_at" timestamp with time zone,
	"method" text,
	"signed_name" text,
	"identity_code" text,
	"signature_xml" text,
	"ip" text,
	"user_agent" text,
	"email_code_hash" text,
	"email_code_expires_at" timestamp with time zone,
	"email_code_tries" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "signer_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "sign"."smart_id_attempt" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"signer_id" uuid NOT NULL,
	"stage" text NOT NULL,
	"session_id" text NOT NULL,
	"document_number" text,
	"cert_der" text,
	"signature_id" text,
	"signing_time" timestamp with time zone,
	"code" text,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sign"."signer" ADD CONSTRAINT "signer_document_id_document_id_fk" FOREIGN KEY ("document_id") REFERENCES "sign"."document"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sign"."smart_id_attempt" ADD CONSTRAINT "smart_id_attempt_signer_id_signer_id_fk" FOREIGN KEY ("signer_id") REFERENCES "sign"."signer"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "document_workspace_id_owner_id_index" ON "sign"."document" USING btree ("workspace_id","owner_id");--> statement-breakpoint
CREATE INDEX "signer_document_id_index" ON "sign"."signer" USING btree ("document_id");--> statement-breakpoint
CREATE INDEX "smart_id_attempt_signer_id_created_at_index" ON "sign"."smart_id_attempt" USING btree ("signer_id","created_at");