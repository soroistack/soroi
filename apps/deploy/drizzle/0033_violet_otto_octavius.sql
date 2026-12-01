ALTER TABLE "oauth_authorization" ADD COLUMN "resource" text;--> statement-breakpoint
ALTER TABLE "oauth_token" ADD COLUMN "resource" text;