CREATE TABLE `shelf_picks` (
	`shelf_id` text NOT NULL,
	`device` text NOT NULL,
	`support` text NOT NULL,
	PRIMARY KEY(`shelf_id`, `device`, `support`),
	FOREIGN KEY (`shelf_id`) REFERENCES `shelves`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `shelves` (
	`id` text PRIMARY KEY NOT NULL,
	`class_id` text NOT NULL,
	`code` text NOT NULL,
	`people` integer NOT NULL,
	`created_by_id` text NOT NULL,
	`created_at` integer NOT NULL,
	`expires_at` integer NOT NULL,
	FOREIGN KEY (`class_id`) REFERENCES `class_groups`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`created_by_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `shelves_code_idx` ON `shelves` (`code`);--> statement-breakpoint
CREATE UNIQUE INDEX `shelves_class_idx` ON `shelves` (`class_id`);--> statement-breakpoint
ALTER TABLE `marks` ADD `support_given` integer;--> statement-breakpoint
ALTER TABLE `marks` ADD `barrier` text;