ALTER TABLE "design_feedback" ADD COLUMN "tweaks" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "design_mockups" ADD COLUMN "tweaks" jsonb DEFAULT '[]'::jsonb NOT NULL;