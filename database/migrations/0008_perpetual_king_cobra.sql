CREATE TYPE "public"."reseller_application_status" AS ENUM('pending', 'approved', 'rejected');--> statement-breakpoint
CREATE TABLE "reseller_applications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"country_id" uuid NOT NULL,
	"city" text NOT NULL,
	"business_name" text,
	"selling_experience" text,
	"application_reason" text,
	"status" "reseller_application_status" DEFAULT 'pending' NOT NULL,
	"reviewed_by" uuid,
	"reviewed_at" timestamp with time zone,
	"review_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reseller_applications_city_not_empty_check" CHECK (length(trim("reseller_applications"."city")) > 0)
);
--> statement-breakpoint
ALTER TABLE "reseller_applications" ADD CONSTRAINT "reseller_applications_user_id_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reseller_applications" ADD CONSTRAINT "reseller_applications_country_id_countries_id_fk" FOREIGN KEY ("country_id") REFERENCES "public"."countries"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reseller_applications" ADD CONSTRAINT "reseller_applications_reviewed_by_profiles_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "reseller_applications_user_idx" ON "reseller_applications" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "reseller_applications_country_idx" ON "reseller_applications" USING btree ("country_id");--> statement-breakpoint
CREATE INDEX "reseller_applications_status_created_idx" ON "reseller_applications" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "reseller_applications_reviewer_idx" ON "reseller_applications" USING btree ("reviewed_by");--> statement-breakpoint
CREATE UNIQUE INDEX "reseller_applications_one_pending_per_user_idx" ON "reseller_applications" USING btree ("user_id") WHERE "reseller_applications"."status" = 'pending';