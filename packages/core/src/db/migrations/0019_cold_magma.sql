CREATE TABLE "library_drafts" (
	"id" text PRIMARY KEY NOT NULL,
	"design_id" text NOT NULL,
	"name" text NOT NULL,
	"design_sha" text NOT NULL,
	"status" text DEFAULT 'preparing' NOT NULL,
	"step" text DEFAULT 'freeze' NOT NULL,
	"fields" jsonb NOT NULL,
	"prompt" text DEFAULT '' NOT NULL,
	"prompt_edited" boolean DEFAULT false NOT NULL,
	"usage" text DEFAULT '' NOT NULL,
	"report" jsonb NOT NULL,
	"manifest" jsonb,
	"storage" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "library_drafts_design_idx" ON "library_drafts" USING btree ("design_id","created_at");