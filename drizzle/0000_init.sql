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
	`plan_line_id` text,
	`due_cents` integer NOT NULL,
	`position` integer DEFAULT 0 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`appointment_id`) REFERENCES `appointment`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`treatment_type_id`) REFERENCES `treatment_type`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`plan_line_id`) REFERENCES `plan_line`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "item_due_non_negative" CHECK("appointment_item"."due_cents" >= 0)
);
--> statement-breakpoint
CREATE INDEX `item_appointment_idx` ON `appointment_item` (`appointment_id`);--> statement-breakpoint
CREATE INDEX `item_plan_line_idx` ON `appointment_item` (`plan_line_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `item_one_line_per_appointment` ON `appointment_item` (`appointment_id`,`plan_line_id`) WHERE "appointment_item"."plan_line_id" is not null;--> statement-breakpoint
CREATE TABLE `backup_blob` (
	`sha256` text PRIMARY KEY NOT NULL,
	`drive_file_id` text NOT NULL,
	`size_bytes` integer NOT NULL,
	`uploaded_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `backup_log` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`kind` text NOT NULL,
	`destination` text NOT NULL,
	`remote_file_id` text,
	`schema_version` integer NOT NULL,
	`documents_count` integer,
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
CREATE TABLE `document` (
	`id` text PRIMARY KEY NOT NULL,
	`patient_id` text NOT NULL,
	`plan_id` text,
	`kind` text NOT NULL,
	`title` text NOT NULL,
	`document_on` text NOT NULL,
	`files_count` integer NOT NULL,
	`total_size_bytes` integer NOT NULL,
	`source` text NOT NULL,
	`notes` text,
	`deleted_at` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`patient_id`) REFERENCES `patient`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`plan_id`) REFERENCES `treatment_plan`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "document_kind_values" CHECK("document"."kind" in ('report', 'image', 'prescription', 'consent')),
	CONSTRAINT "document_files_positive" CHECK("document"."files_count" >= 1),
	CONSTRAINT "document_title_length" CHECK(length("document"."title") between 1 and 120)
);
--> statement-breakpoint
CREATE INDEX `document_patient_date_idx` ON `document` (`patient_id`,`document_on`);--> statement-breakpoint
CREATE INDEX `document_patient_kind_idx` ON `document` (`patient_id`,`kind`);--> statement-breakpoint
CREATE INDEX `document_plan_idx` ON `document` (`plan_id`);--> statement-breakpoint
CREATE INDEX `document_deleted_idx` ON `document` (`deleted_at`);--> statement-breakpoint
CREATE TABLE `document_event` (
	`id` text PRIMARY KEY NOT NULL,
	`document_id` text,
	`patient_id` text NOT NULL,
	`action` text NOT NULL,
	`at` text NOT NULL,
	FOREIGN KEY (`document_id`) REFERENCES `document`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`patient_id`) REFERENCES `patient`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `document_event_patient_idx` ON `document_event` (`patient_id`,`at`);--> statement-breakpoint
CREATE TABLE `document_file` (
	`id` text PRIMARY KEY NOT NULL,
	`document_id` text NOT NULL,
	`position` integer NOT NULL,
	`mime_type` text NOT NULL,
	`size_bytes` integer NOT NULL,
	`page_count` integer,
	`vault_file` text NOT NULL,
	`content_key` text NOT NULL,
	`content_nonce` text NOT NULL,
	`content_sha256` text NOT NULL,
	`thumb_file` text,
	`thumb_nonce` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`document_id`) REFERENCES `document`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "document_file_size_limit" CHECK("document_file"."size_bytes" between 1 and 26214400)
);
--> statement-breakpoint
CREATE INDEX `document_file_doc_idx` ON `document_file` (`document_id`,`position`);--> statement-breakpoint
CREATE UNIQUE INDEX `document_file_vault_unique` ON `document_file` (`vault_file`);--> statement-breakpoint
CREATE TABLE `patient` (
	`id` text PRIMARY KEY NOT NULL,
	`first_name` text NOT NULL,
	`last_name` text NOT NULL,
	`phone_e164` text,
	`email` text,
	`tax_code` text,
	`birth_on` text,
	`address` text,
	`prescribing_doctor` text,
	`privacy_consent_on` text,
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
	`plan_id` text,
	`amount_cents` integer NOT NULL,
	`paid_on` text NOT NULL,
	`method` text NOT NULL,
	`kind` text DEFAULT 'payment' NOT NULL,
	`notes` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`patient_id`) REFERENCES `patient`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`plan_id`) REFERENCES `treatment_plan`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "payment_amount_positive" CHECK("payment"."amount_cents" > 0),
	CONSTRAINT "payment_method_values" CHECK("payment"."method" in ('cash', 'card', 'bank_transfer'))
);
--> statement-breakpoint
CREATE INDEX `payment_paid_on_idx` ON `payment` (`paid_on`);--> statement-breakpoint
CREATE INDEX `payment_patient_idx` ON `payment` (`patient_id`);--> statement-breakpoint
CREATE INDEX `payment_plan_idx` ON `payment` (`plan_id`);--> statement-breakpoint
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
CREATE UNIQUE INDEX `allocation_unique_pair` ON `payment_allocation` (`payment_id`,`appointment_item_id`);--> statement-breakpoint
CREATE TABLE `plan_change` (
	`id` text PRIMARY KEY NOT NULL,
	`plan_id` text NOT NULL,
	`plan_line_id` text,
	`field` text NOT NULL,
	`old_value` text,
	`new_value` text,
	`changed_at` text NOT NULL,
	FOREIGN KEY (`plan_id`) REFERENCES `treatment_plan`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`plan_line_id`) REFERENCES `plan_line`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE TABLE `plan_installment` (
	`id` text PRIMARY KEY NOT NULL,
	`plan_id` text NOT NULL,
	`number` integer NOT NULL,
	`due_on` text NOT NULL,
	`amount_cents` integer NOT NULL,
	`cancelled_at` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`plan_id`) REFERENCES `treatment_plan`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "installment_amount_positive" CHECK("plan_installment"."amount_cents" > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `installment_number_unique` ON `plan_installment` (`plan_id`,`number`);--> statement-breakpoint
CREATE INDEX `installment_plan_due_idx` ON `plan_installment` (`plan_id`,`due_on`);--> statement-breakpoint
CREATE TABLE `plan_line` (
	`id` text PRIMARY KEY NOT NULL,
	`plan_id` text NOT NULL,
	`treatment_type_id` text NOT NULL,
	`sessions_count` integer NOT NULL,
	`agreed_price_cents` integer NOT NULL,
	`duration_min` integer NOT NULL,
	`position` integer NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`plan_id`) REFERENCES `treatment_plan`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`treatment_type_id`) REFERENCES `treatment_type`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "plan_line_sessions_positive" CHECK("plan_line"."sessions_count" >= 1),
	CONSTRAINT "plan_line_price_non_negative" CHECK("plan_line"."agreed_price_cents" >= 0),
	CONSTRAINT "plan_line_duration_range" CHECK("plan_line"."duration_min" between 5 and 240)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `plan_line_unique_treatment` ON `plan_line` (`plan_id`,`treatment_type_id`);--> statement-breakpoint
CREATE INDEX `plan_line_plan_idx` ON `plan_line` (`plan_id`,`position`);--> statement-breakpoint
CREATE TABLE `setting` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `treatment_plan` (
	`id` text PRIMARY KEY NOT NULL,
	`patient_id` text NOT NULL,
	`title` text NOT NULL,
	`start_on` text NOT NULL,
	`weekly_frequency` integer NOT NULL,
	`payment_mode` text DEFAULT 'per_session' NOT NULL,
	`installment_count` integer,
	`installment_cadence` text,
	`schedule_rule` text,
	`status` text DEFAULT 'active' NOT NULL,
	`closed_at` text,
	`notes` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`patient_id`) REFERENCES `patient`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "plan_frequency_range" CHECK("treatment_plan"."weekly_frequency" between 1 and 7),
	CONSTRAINT "plan_payment_mode_values" CHECK("treatment_plan"."payment_mode" in ('per_session', 'upfront', 'installments')),
	CONSTRAINT "plan_status_values" CHECK("treatment_plan"."status" in ('active', 'completed', 'interrupted')),
	CONSTRAINT "plan_installments_consistent" CHECK("treatment_plan"."payment_mode" <> 'installments' or coalesce("treatment_plan"."installment_count", 0) >= 2)
);
--> statement-breakpoint
CREATE INDEX `plan_patient_idx` ON `treatment_plan` (`patient_id`,`status`);--> statement-breakpoint
CREATE TABLE `treatment_type` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`kind` text DEFAULT 'session' NOT NULL,
	`price_cents` integer NOT NULL,
	`usual_duration_min` integer NOT NULL,
	`color` text NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`plan_eligible` integer DEFAULT true NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`archived_at` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT "treatment_price_non_negative" CHECK("treatment_type"."price_cents" >= 0),
	CONSTRAINT "treatment_duration_range" CHECK("treatment_type"."usual_duration_min" between 5 and 240),
	CONSTRAINT "treatment_kind_values" CHECK("treatment_type"."kind" in ('visit', 'session', 'check', 'online'))
);
