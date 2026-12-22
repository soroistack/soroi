-- Decks were drawings. The new slides cannot be made from them, so they go.
DELETE FROM "slides"."deck";--> statement-breakpoint
ALTER TABLE "slides"."deck" DROP COLUMN "elements";--> statement-breakpoint
ALTER TABLE "slides"."deck" DROP COLUMN "slide_order";
