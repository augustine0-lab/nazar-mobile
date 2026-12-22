CREATE TABLE `class_portraits` (
	`id` text PRIMARY KEY NOT NULL,
	`class_id` text NOT NULL,
	`code` text NOT NULL,
	`created_by_id` text NOT NULL,
	`created_at` integer NOT NULL,
	`expires_at` integer NOT NULL,
	`summary` text,
	FOREIGN KEY (`class_id`) REFERENCES `class_groups`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`created_by_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `class_portraits_class_id_unique` ON `class_portraits` (`class_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `class_portraits_code_unique` ON `class_portraits` (`code`);--> statement-breakpoint
CREATE TABLE `plan_voices` (
	`plan_id` text PRIMARY KEY NOT NULL,
	`student_id` text NOT NULL,
	`answers` text NOT NULL,
	`asks` text NOT NULL,
	`answered_at` integer NOT NULL,
	FOREIGN KEY (`plan_id`) REFERENCES `support_plans`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `portrait_answers` (
	`portrait_id` text NOT NULL,
	`device` text NOT NULL,
	`answers` text NOT NULL,
	PRIMARY KEY(`portrait_id`, `device`),
	FOREIGN KEY (`portrait_id`) REFERENCES `class_portraits`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
ALTER TABLE `goals` ADD `promise` text;