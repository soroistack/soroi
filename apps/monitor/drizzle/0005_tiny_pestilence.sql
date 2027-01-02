ALTER TABLE `issue` ADD `alert_pending` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `project` ADD `email_alerts` integer DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE `project` ADD `alerted_at` integer;