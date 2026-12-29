CREATE SCHEMA "games";
--> statement-breakpoint
CREATE TABLE "games"."player" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"name" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "games"."run" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"game" text NOT NULL,
	"track" text NOT NULL,
	"rules" integer NOT NULL,
	"time_ms" integer NOT NULL,
	"inputs" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "run_userId_game_track_rules_unique" UNIQUE("user_id","game","track","rules")
);
--> statement-breakpoint
ALTER TABLE "games"."run" ADD CONSTRAINT "run_user_id_player_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "games"."player"("user_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "run_game_track_rules_time_ms_index" ON "games"."run" USING btree ("game","track","rules","time_ms");