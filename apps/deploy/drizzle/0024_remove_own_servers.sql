-- Own servers are gone from Dokkr. Refuse to run while one is still live: adopt it first
-- with the previous release (pnpm server:adopt <name> --yes).
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "cloud_resource"
    WHERE "kind" = 'server'
      AND "gone_at" IS NULL
      AND "data"->'serverType'->>'name' = 'own'
  ) THEN
    RAISE EXCEPTION 'Own servers still exist. Adopt them with pnpm server:adopt on the previous release first.';
  END IF;
END $$;
--> statement-breakpoint
DELETE FROM "cloud_resource" WHERE "hetzner_project_id" IN (SELECT "id" FROM "hetzner_project" WHERE "purpose" = 'own-servers');--> statement-breakpoint
DELETE FROM "hetzner_project" WHERE "purpose" = 'own-servers';--> statement-breakpoint
ALTER TABLE "app_server" DROP COLUMN "attached";
