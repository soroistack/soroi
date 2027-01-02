CREATE TABLE "mail"."spam_sender" (
	"mailbox_id" uuid NOT NULL,
	"sender_key" text NOT NULL,
	CONSTRAINT "spam_sender_mailbox_id_sender_key_pk" PRIMARY KEY("mailbox_id","sender_key")
);
--> statement-breakpoint
ALTER TABLE "mail"."spam_sender" ADD CONSTRAINT "spam_sender_mailbox_id_mailbox_id_fk" FOREIGN KEY ("mailbox_id") REFERENCES "mail"."mailbox"("id") ON DELETE cascade ON UPDATE no action;