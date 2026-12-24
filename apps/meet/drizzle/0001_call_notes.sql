CREATE TABLE "meet"."call" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"meeting_id" uuid NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"transcript_on" boolean DEFAULT false NOT NULL,
	"board_on" boolean DEFAULT false NOT NULL,
	"board" jsonb,
	"board_revision" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "meet"."call_line" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"call_id" uuid NOT NULL,
	"speaker" text NOT NULL,
	"text" text NOT NULL,
	"said_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "meet"."person" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"always_transcribe" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
ALTER TABLE "meet"."call" ADD CONSTRAINT "call_meeting_id_meeting_id_fk" FOREIGN KEY ("meeting_id") REFERENCES "meet"."meeting"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meet"."call_line" ADD CONSTRAINT "call_line_call_id_call_id_fk" FOREIGN KEY ("call_id") REFERENCES "meet"."call"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "call_meeting_idx" ON "meet"."call" USING btree ("meeting_id","started_at");--> statement-breakpoint
CREATE INDEX "call_line_call_idx" ON "meet"."call_line" USING btree ("call_id","id");