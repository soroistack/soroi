DROP INDEX "database_backup_label_idx";--> statement-breakpoint
ALTER TABLE "database_backup" ALTER COLUMN "error" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "database_backup" ALTER COLUMN "error" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "database_backup" ALTER COLUMN "error" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "database_backup" ADD COLUMN "command_id" uuid NOT NULL;--> statement-breakpoint
ALTER TABLE "database_backup" ADD COLUMN "object_key" text NOT NULL;--> statement-breakpoint
ALTER TABLE "database_backup" ADD COLUMN "status" text NOT NULL;--> statement-breakpoint
ALTER TABLE "database_backup" ADD COLUMN "parts" integer;--> statement-breakpoint
ALTER TABLE "database_backup" ADD COLUMN "alerted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "database_backup" ADD COLUMN "created_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "database_backup" ADD COLUMN "finished_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "database_restore" ADD COLUMN "backup_id" uuid NOT NULL;--> statement-breakpoint
ALTER TABLE "database_test_restore" ADD COLUMN "backup_id" uuid NOT NULL;--> statement-breakpoint
ALTER TABLE "database_restore" ADD CONSTRAINT "database_restore_backup_id_database_backup_id_fk" FOREIGN KEY ("backup_id") REFERENCES "public"."database_backup"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "database_test_restore" ADD CONSTRAINT "database_test_restore_backup_id_database_backup_id_fk" FOREIGN KEY ("backup_id") REFERENCES "public"."database_backup"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "database_backup_database_idx" ON "database_backup" USING btree ("database_id","created_at" DESC NULLS LAST);--> statement-breakpoint
ALTER TABLE "database_backup" DROP COLUMN "label";--> statement-breakpoint
ALTER TABLE "database_backup" DROP COLUMN "type";--> statement-breakpoint
ALTER TABLE "database_backup" DROP COLUMN "started_at";--> statement-breakpoint
ALTER TABLE "database_backup" DROP COLUMN "stopped_at";--> statement-breakpoint
ALTER TABLE "database_backup" DROP COLUMN "repo_size_bytes";--> statement-breakpoint
ALTER TABLE "database_backup" DROP COLUMN "wal_start";--> statement-breakpoint
ALTER TABLE "database_backup" DROP COLUMN "wal_stop";--> statement-breakpoint
ALTER TABLE "database_backup" DROP COLUMN "expired_at";--> statement-breakpoint
ALTER TABLE "database_backup" DROP COLUMN "synced_at";--> statement-breakpoint
ALTER TABLE "database_restore" DROP COLUMN "target_type";--> statement-breakpoint
ALTER TABLE "database_restore" DROP COLUMN "target_time";--> statement-breakpoint
ALTER TABLE "database_restore" DROP COLUMN "backup_label";--> statement-breakpoint
ALTER TABLE "database_restore" DROP COLUMN "restored_backup";--> statement-breakpoint
ALTER TABLE "database_test_restore" DROP COLUMN "target_time";--> statement-breakpoint
ALTER TABLE "database_test_restore" DROP COLUMN "expected_min_sentinel_seq";--> statement-breakpoint
ALTER TABLE "database_test_restore" DROP COLUMN "checks";--> statement-breakpoint
ALTER TABLE "managed_database" DROP COLUMN "encrypted_backup_cipher_pass";--> statement-breakpoint
ALTER TABLE "managed_database" DROP COLUMN "backup_bucket";--> statement-breakpoint
ALTER TABLE "managed_database" DROP COLUMN "backup_repo_path";--> statement-breakpoint
ALTER TABLE "managed_database" DROP COLUMN "backup_retention_days";--> statement-breakpoint
ALTER TABLE "managed_database" DROP COLUMN "backups_purged_at";