CREATE TABLE `experiment_logs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`experiment_id` integer NOT NULL,
	`date` text NOT NULL,
	`arm` text NOT NULL,
	`value` real,
	`note` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`experiment_id`) REFERENCES `experiments`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `experiment_logs_unique` ON `experiment_logs` (`experiment_id`,`date`);--> statement-breakpoint
CREATE INDEX `experiment_logs_exp_idx` ON `experiment_logs` (`experiment_id`);--> statement-breakpoint
CREATE TABLE `experiments` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`protocol_slug` text NOT NULL,
	`title` text NOT NULL,
	`arm_a` text NOT NULL,
	`arm_b` text NOT NULL,
	`outcome_metric` text NOT NULL,
	`started_on` text NOT NULL,
	`duration_days` integer DEFAULT 14 NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`created_at` text NOT NULL
);
