CREATE TABLE "support"."channel_unsent" (
	"channel_id" uuid NOT NULL,
	"external_id" text NOT NULL,
	CONSTRAINT "channel_unsent_channel_id_external_id_pk" PRIMARY KEY("channel_id","external_id")
);
--> statement-breakpoint
ALTER TABLE "support"."channel_unsent" ADD CONSTRAINT "channel_unsent_channel_id_channel_id_fk" FOREIGN KEY ("channel_id") REFERENCES "support"."channel"("id") ON DELETE cascade ON UPDATE no action;