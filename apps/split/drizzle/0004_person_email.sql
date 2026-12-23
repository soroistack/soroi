ALTER TABLE "split"."person" ADD COLUMN "email" text;--> statement-breakpoint
CREATE INDEX "person_email_index" ON "split"."person" USING btree ("email") WHERE "split"."person"."email" is not null;