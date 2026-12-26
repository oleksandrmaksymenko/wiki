CREATE TABLE "uploads" (
	"id" varchar(32) PRIMARY KEY NOT NULL,
	"sha256" varchar(64) NOT NULL,
	"mime" varchar(32) NOT NULL,
	"size" integer NOT NULL,
	"filename" varchar(255) DEFAULT '' NOT NULL,
	"data" "bytea" NOT NULL,
	"uploader_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "pages" ADD COLUMN "google_file_id" varchar(128);--> statement-breakpoint
ALTER TABLE "pages" ADD COLUMN "google_file_kind" varchar(16);--> statement-breakpoint
ALTER TABLE "uploads" ADD CONSTRAINT "uploads_uploader_id_users_id_fk" FOREIGN KEY ("uploader_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "uploads_sha256_idx" ON "uploads" USING btree ("sha256");