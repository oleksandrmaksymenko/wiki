ALTER TABLE "pages" ADD COLUMN "is_protected" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "pages" ADD COLUMN "deleted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "pages" ADD COLUMN "deleted_by_id" integer;--> statement-breakpoint
ALTER TABLE "pages" ADD COLUMN "delete_reason" varchar(300);--> statement-breakpoint
ALTER TABLE "revisions" ADD COLUMN "action" varchar(16) DEFAULT 'edit' NOT NULL;--> statement-breakpoint
ALTER TABLE "pages" ADD CONSTRAINT "pages_deleted_by_id_users_id_fk" FOREIGN KEY ("deleted_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
-- The built-in guides can't be deleted.
UPDATE "pages" SET "is_protected" = true WHERE "slug" IN ('markdown', 'діаграми', 'ласкаво-просимо', 'імпорт-з-google');
