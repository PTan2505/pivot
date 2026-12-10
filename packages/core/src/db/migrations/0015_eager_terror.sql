CREATE TABLE "design_skills" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"origin" text NOT NULL,
	"project" text DEFAULT '' NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"path" text DEFAULT '' NOT NULL,
	"hash" text DEFAULT '' NOT NULL,
	"label" text DEFAULT 'unclassified' NOT NULL,
	"label_source" text DEFAULT 'rule' NOT NULL,
	"label_reason" text DEFAULT '' NOT NULL,
	"labelled_hash" text DEFAULT '' NOT NULL,
	"missing" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "design_stacks" (
	"scope" text NOT NULL,
	"key" text DEFAULT '' NOT NULL,
	"roles" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "design_stacks_scope_key_pk" PRIMARY KEY("scope","key")
);
--> statement-breakpoint
ALTER TABLE "design_sessions" ADD COLUMN "stack" jsonb;--> statement-breakpoint
CREATE UNIQUE INDEX "design_skills_unique_idx" ON "design_skills" USING btree ("origin","project","name");