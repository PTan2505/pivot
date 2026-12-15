CREATE TABLE "design_project_paths" (
	"path" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "design_projects" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "design_sessions" ADD COLUMN "project_id" text;--> statement-breakpoint
ALTER TABLE "design_sessions" ADD COLUMN "repos" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "design_project_paths" ADD CONSTRAINT "design_project_paths_project_id_design_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."design_projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "design_project_paths_project_idx" ON "design_project_paths" USING btree ("project_id");--> statement-breakpoint
ALTER TABLE "design_sessions" ADD CONSTRAINT "design_sessions_project_id_design_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."design_projects"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "design_sessions_project_id_idx" ON "design_sessions" USING btree ("project_id","updated_at");