CREATE TABLE `appointment` (
	`id` text PRIMARY KEY NOT NULL,
	`patient_id` text NOT NULL,
	`start_at` text NOT NULL,
	`end_at` text NOT NULL,
	`status` text DEFAULT 'scheduled' NOT NULL,
	`notes` text,
	`source` text DEFAULT 'staff' NOT NULL,
	`status_changed_at` text,
	`reminder_opened_at` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`patient_id`) REFERENCES `patient`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "appointment_end_after_start" CHECK("appointment"."end_at" > "appointment"."start_at"),
	CONSTRAINT "appointment_status_values" CHECK("appointment"."status" in ('scheduled', 'done'))
);
--> statement-breakpoint
CREATE INDEX `appointment_start_idx` ON `appointment` (`start_at`);--> statement-breakpoint
CREATE INDEX `appointment_patient_start_idx` ON `appointment` (`patient_id`,`start_at`);--> statement-breakpoint
CREATE INDEX `appointment_status_start_idx` ON `appointment` (`status`,`start_at`);--> statement-breakpoint
CREATE TABLE `appointment_item` (
	`id` text PRIMARY KEY NOT NULL,
	`appointment_id` text NOT NULL,
	`treatment_type_id` text NOT NULL,
	`series_id` text,
	`due_cents` integer NOT NULL,
	`position` integer DEFAULT 0 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`appointment_id`) REFERENCES `appointment`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`treatment_type_id`) REFERENCES `treatment_type`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`series_id`) REFERENCES `session_series`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "item_due_non_negative" CHECK("appointment_item"."due_cents" >= 0)
);
--> statement-breakpoint
CREATE INDEX `item_appointment_idx` ON `appointment_item` (`appointment_id`);--> statement-breakpoint
CREATE INDEX `item_series_idx` ON `appointment_item` (`series_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `item_one_series_per_appointment` ON `appointment_item` (`appointment_id`,`series_id`) WHERE "appointment_item"."series_id" is not null;--> statement-breakpoint
CREATE TABLE `backup_log` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`kind` text NOT NULL,
	`destination` text NOT NULL,
	`remote_file_id` text,
	`schema_version` integer NOT NULL,
	`size_bytes` integer,
	`key_generation` integer NOT NULL,
	`status` text NOT NULL,
	`error_code` text
);
--> statement-breakpoint
CREATE TABLE `calendar_closure` (
	`id` text PRIMARY KEY NOT NULL,
	`start_on` text NOT NULL,
	`end_on` text NOT NULL,
	`label` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `patient` (
	`id` text PRIMARY KEY NOT NULL,
	`first_name` text NOT NULL,
	`last_name` text NOT NULL,
	`phone_e164` text,
	`email` text,
	`tax_code` text,
	`admin_notes` text,
	`search_key` text NOT NULL,
	`last_used_at` text,
	`archived_at` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT "patient_names_not_empty" CHECK(length("patient"."first_name") > 0 and length("patient"."last_name") > 0)
);
--> statement-breakpoint
CREATE INDEX `patient_search_idx` ON `patient` (`search_key`);--> statement-breakpoint
CREATE INDEX `patient_last_used_idx` ON `patient` (`last_used_at`);--> statement-breakpoint
CREATE TABLE `payment` (
	`id` text PRIMARY KEY NOT NULL,
	`patient_id` text NOT NULL,
	`series_id` text,
	`amount_cents` integer NOT NULL,
	`paid_on` text NOT NULL,
	`method` text NOT NULL,
	`kind` text DEFAULT 'payment' NOT NULL,
	`notes` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`patient_id`) REFERENCES `patient`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`series_id`) REFERENCES `session_series`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "payment_amount_positive" CHECK("payment"."amount_cents" > 0)
);
--> statement-breakpoint
CREATE INDEX `payment_paid_on_idx` ON `payment` (`paid_on`);--> statement-breakpoint
CREATE INDEX `payment_patient_idx` ON `payment` (`patient_id`);--> statement-breakpoint
CREATE INDEX `payment_series_idx` ON `payment` (`series_id`);--> statement-breakpoint
CREATE TABLE `payment_allocation` (
	`id` text PRIMARY KEY NOT NULL,
	`payment_id` text NOT NULL,
	`appointment_item_id` text NOT NULL,
	`amount_cents` integer NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`payment_id`) REFERENCES `payment`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`appointment_item_id`) REFERENCES `appointment_item`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "allocation_amount_positive" CHECK("payment_allocation"."amount_cents" > 0)
);
--> statement-breakpoint
CREATE INDEX `allocation_payment_idx` ON `payment_allocation` (`payment_id`);--> statement-breakpoint
CREATE INDEX `allocation_item_idx` ON `payment_allocation` (`appointment_item_id`);--> statement-breakpoint
CREATE TABLE `series_count_change` (
	`id` text PRIMARY KEY NOT NULL,
	`series_id` text NOT NULL,
	`old_count` integer NOT NULL,
	`new_count` integer NOT NULL,
	`changed_at` text NOT NULL,
	FOREIGN KEY (`series_id`) REFERENCES `session_series`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `session_series` (
	`id` text PRIMARY KEY NOT NULL,
	`patient_id` text NOT NULL,
	`treatment_type_id` text NOT NULL,
	`planned_count` integer NOT NULL,
	`start_on` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`closed_at` text,
	`notes` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`patient_id`) REFERENCES `patient`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`treatment_type_id`) REFERENCES `treatment_type`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "series_planned_positive" CHECK("session_series"."planned_count" >= 1)
);
--> statement-breakpoint
CREATE INDEX `series_patient_idx` ON `session_series` (`patient_id`,`status`);--> statement-breakpoint
CREATE TABLE `setting` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `treatment_type` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`price_cents` integer NOT NULL,
	`usual_duration_min` integer NOT NULL,
	`color` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`archived_at` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT "treatment_price_non_negative" CHECK("treatment_type"."price_cents" >= 0),
	CONSTRAINT "treatment_duration_range" CHECK("treatment_type"."usual_duration_min" between 5 and 240)
);
