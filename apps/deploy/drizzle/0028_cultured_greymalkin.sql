ALTER TABLE "app_server_metric_sample" ADD COLUMN "disk_used_bytes" bigint;--> statement-breakpoint
ALTER TABLE "app_server_metric_sample" ADD COLUMN "disk_total_bytes" bigint;--> statement-breakpoint
ALTER TABLE "app_server_metric_sample" ADD COLUMN "disk_free_bytes" bigint;