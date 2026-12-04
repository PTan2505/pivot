ALTER TABLE "design_mockups" ALTER COLUMN "html" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "design_mockups" ADD COLUMN "html_key" text;--> statement-breakpoint
ALTER TABLE "design_mockups" ADD COLUMN "html_storage" text;--> statement-breakpoint
ALTER TABLE "design_mockups" ADD COLUMN "html_parts" jsonb;--> statement-breakpoint
ALTER TABLE "design_mockups" ADD COLUMN "html_bytes" integer;--> statement-breakpoint
ALTER TABLE "design_mockups" ADD CONSTRAINT "design_mockups_html_held" CHECK ("design_mockups"."html" IS NOT NULL OR "design_mockups"."html_key" IS NOT NULL);