-- OAuth tokens are now stored as sha256 hex. Hash the plain tokens issued before this change.
UPDATE "oauth_access_token" SET "access_token" = encode(sha256(convert_to("access_token", 'UTF8')), 'hex') WHERE "access_token" IS NOT NULL AND "access_token" !~ '^[0-9a-f]{64}$';--> statement-breakpoint
UPDATE "oauth_access_token" SET "refresh_token" = encode(sha256(convert_to("refresh_token", 'UTF8')), 'hex') WHERE "refresh_token" IS NOT NULL AND "refresh_token" !~ '^[0-9a-f]{64}$';
