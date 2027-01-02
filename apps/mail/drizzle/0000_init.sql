CREATE SCHEMA "mail";
--> statement-breakpoint
CREATE TABLE "mail"."draft" (
	"id" uuid PRIMARY KEY NOT NULL,
	"mailbox_id" uuid NOT NULL,
	"content" text NOT NULL,
	"reply_to_id" uuid,
	"sending_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mail"."draft_file" (
	"id" uuid PRIMARY KEY NOT NULL,
	"draft_id" uuid NOT NULL,
	"head" text NOT NULL,
	"size" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mail"."import" (
	"id" uuid PRIMARY KEY NOT NULL,
	"mailbox_id" uuid NOT NULL,
	"name" text NOT NULL,
	"size" bigint NOT NULL,
	"parts" integer DEFAULT 0 NOT NULL,
	"state" text NOT NULL,
	"read_bytes" bigint DEFAULT 0 NOT NULL,
	"added" integer DEFAULT 0 NOT NULL,
	"duplicates" integer DEFAULT 0 NOT NULL,
	"skipped" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mail"."mailbox" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"number" integer NOT NULL,
	"address" text NOT NULL,
	"inbound_name" text NOT NULL,
	"lookup_key" text NOT NULL,
	"google" text,
	"google_lost_at" timestamp with time zone,
	"forwarding" text,
	"last_inbound_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mailbox_inboundName_unique" UNIQUE("inbound_name"),
	CONSTRAINT "mailbox_userId_number_unique" UNIQUE("user_id","number")
);
--> statement-breakpoint
CREATE TABLE "mail"."label" (
	"id" uuid PRIMARY KEY NOT NULL,
	"mailbox_id" uuid NOT NULL,
	"name" text NOT NULL,
	"name_key" text NOT NULL,
	CONSTRAINT "label_mailboxId_nameKey_unique" UNIQUE("mailbox_id","name_key")
);
--> statement-breakpoint
CREATE TABLE "mail"."message" (
	"id" uuid PRIMARY KEY NOT NULL,
	"mailbox_id" uuid NOT NULL,
	"thread_id" uuid NOT NULL,
	"id_key" text NOT NULL,
	"ref_keys" text[] NOT NULL,
	"gmail_id" text,
	"head" text NOT NULL,
	"text" text NOT NULL,
	"html" text,
	"files" text NOT NULL,
	"has_files" boolean NOT NULL,
	"outgoing" boolean NOT NULL,
	"unread" boolean NOT NULL,
	"sender_check" text,
	"size" bigint NOT NULL,
	"at" timestamp with time zone NOT NULL,
	CONSTRAINT "message_mailboxId_idKey_unique" UNIQUE("mailbox_id","id_key"),
	CONSTRAINT "message_mailboxId_gmailId_unique" UNIQUE("mailbox_id","gmail_id")
);
--> statement-breakpoint
CREATE TABLE "mail"."thread" (
	"id" uuid PRIMARY KEY NOT NULL,
	"mailbox_id" uuid NOT NULL,
	"place" text NOT NULL,
	"head" text NOT NULL,
	"subject_key" text NOT NULL,
	"gmail_thread_id" text,
	"unread" integer DEFAULT 0 NOT NULL,
	"messages" integer DEFAULT 0 NOT NULL,
	"has_files" boolean DEFAULT false NOT NULL,
	"last_message_at" timestamp with time zone NOT NULL,
	"last_sent_at" timestamp with time zone,
	CONSTRAINT "thread_mailboxId_gmailThreadId_unique" UNIQUE("mailbox_id","gmail_thread_id")
);
--> statement-breakpoint
CREATE TABLE "mail"."thread_label" (
	"thread_id" uuid NOT NULL,
	"label_id" uuid NOT NULL,
	CONSTRAINT "thread_label_thread_id_label_id_pk" PRIMARY KEY("thread_id","label_id")
);
--> statement-breakpoint
ALTER TABLE "mail"."draft" ADD CONSTRAINT "draft_mailbox_id_mailbox_id_fk" FOREIGN KEY ("mailbox_id") REFERENCES "mail"."mailbox"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mail"."draft" ADD CONSTRAINT "draft_reply_to_id_message_id_fk" FOREIGN KEY ("reply_to_id") REFERENCES "mail"."message"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mail"."draft_file" ADD CONSTRAINT "draft_file_draft_id_draft_id_fk" FOREIGN KEY ("draft_id") REFERENCES "mail"."draft"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mail"."import" ADD CONSTRAINT "import_mailbox_id_mailbox_id_fk" FOREIGN KEY ("mailbox_id") REFERENCES "mail"."mailbox"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mail"."label" ADD CONSTRAINT "label_mailbox_id_mailbox_id_fk" FOREIGN KEY ("mailbox_id") REFERENCES "mail"."mailbox"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mail"."message" ADD CONSTRAINT "message_mailbox_id_mailbox_id_fk" FOREIGN KEY ("mailbox_id") REFERENCES "mail"."mailbox"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mail"."message" ADD CONSTRAINT "message_thread_id_thread_id_fk" FOREIGN KEY ("thread_id") REFERENCES "mail"."thread"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mail"."thread" ADD CONSTRAINT "thread_mailbox_id_mailbox_id_fk" FOREIGN KEY ("mailbox_id") REFERENCES "mail"."mailbox"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mail"."thread_label" ADD CONSTRAINT "thread_label_thread_id_thread_id_fk" FOREIGN KEY ("thread_id") REFERENCES "mail"."thread"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mail"."thread_label" ADD CONSTRAINT "thread_label_label_id_label_id_fk" FOREIGN KEY ("label_id") REFERENCES "mail"."label"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "draft_mailbox_id_updated_at_index" ON "mail"."draft" USING btree ("mailbox_id","updated_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "draft_file_draft_id_index" ON "mail"."draft_file" USING btree ("draft_id");--> statement-breakpoint
CREATE INDEX "import_mailbox_id_created_at_index" ON "mail"."import" USING btree ("mailbox_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "message_thread_id_at_index" ON "mail"."message" USING btree ("thread_id","at");--> statement-breakpoint
CREATE INDEX "message_mailbox_id_at_id_index" ON "mail"."message" USING btree ("mailbox_id","at" DESC NULLS LAST,"id");--> statement-breakpoint
CREATE INDEX "message_ref_keys_index" ON "mail"."message" USING gin ("ref_keys") WHERE cardinality(ref_keys) > 0;--> statement-breakpoint
CREATE INDEX "thread_mailbox_id_place_last_message_at_index" ON "mail"."thread" USING btree ("mailbox_id","place","last_message_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "thread_mailbox_id_last_sent_at_index" ON "mail"."thread" USING btree ("mailbox_id","last_sent_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "thread_mailbox_id_subject_key_index" ON "mail"."thread" USING btree ("mailbox_id","subject_key");--> statement-breakpoint
CREATE INDEX "thread_label_label_id_index" ON "mail"."thread_label" USING btree ("label_id");