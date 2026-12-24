CREATE TABLE `external_appointment` (
	`id` text PRIMARY KEY NOT NULL,
	`start_at` text NOT NULL,
	`end_at` text NOT NULL,
	`note` text,
	`cycle_id` text,
	`session_number` integer,
	`session_total` integer,
	CONSTRAINT "external_end_after_start" CHECK("external_appointment"."end_at" > "external_appointment"."start_at"),
	CONSTRAINT "external_note_length" CHECK("external_appointment"."note" is null or length("external_appointment"."note") <= 40),
	CONSTRAINT "external_cycle_consistent" CHECK(("external_appointment"."cycle_id" is null and "external_appointment"."session_number" is null and "external_appointment"."session_total" is null) or ("external_appointment"."cycle_id" is not null and "external_appointment"."session_number" between 1 and "external_appointment"."session_total"))
);
--> statement-breakpoint
CREATE INDEX `external_start_idx` ON `external_appointment` (`start_at`);--> statement-breakpoint
CREATE INDEX `external_end_idx` ON `external_appointment` (`end_at`);--> statement-breakpoint
CREATE INDEX `external_cycle_idx` ON `external_appointment` (`cycle_id`,`session_number`);