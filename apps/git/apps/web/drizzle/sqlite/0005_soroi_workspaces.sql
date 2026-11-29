ALTER TABLE `namespaces` ADD `soroi_workspace_id` text;--> statement-breakpoint
CREATE UNIQUE INDEX `namespaces_soroiWorkspaceId_unique` ON `namespaces` (`soroi_workspace_id`);