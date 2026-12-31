CREATE TYPE "public"."country_serviceability_status" AS ENUM('enabled', 'paused', 'coming_soon');--> statement-breakpoint
CREATE TYPE "public"."partner_location_status" AS ENUM('active', 'inactive');--> statement-breakpoint
CREATE TYPE "public"."partner_store_status" AS ENUM('pending_review', 'active', 'suspended', 'closed');--> statement-breakpoint
CREATE TABLE "countries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"iso2_code" text NOT NULL,
	"iso3_code" text NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "countries_iso2_code_unique" UNIQUE("iso2_code"),
	CONSTRAINT "countries_iso3_code_unique" UNIQUE("iso3_code")
);
--> statement-breakpoint
CREATE TABLE "country_serviceability" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"country_id" uuid NOT NULL,
	"status" "country_serviceability_status" DEFAULT 'coming_soon' NOT NULL,
	"notes" text,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "country_serviceability_country_id_unique" UNIQUE("country_id")
);
--> statement-breakpoint
CREATE TABLE "partner_store_locations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"partner_store_id" uuid NOT NULL,
	"country_id" uuid NOT NULL,
	"location_name" text,
	"address_line_1" text NOT NULL,
	"address_line_2" text,
	"city" text NOT NULL,
	"region" text,
	"postal_code" text,
	"contact_name" text,
	"contact_phone" text,
	"contact_email" text,
	"is_primary" boolean DEFAULT false NOT NULL,
	"status" "partner_location_status" DEFAULT 'active' NOT NULL,
	"internal_notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "partner_stores" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"business_name" text,
	"status" "partner_store_status" DEFAULT 'pending_review' NOT NULL,
	"internal_notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "partner_stores_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "country_serviceability" ADD CONSTRAINT "country_serviceability_country_id_countries_id_fk" FOREIGN KEY ("country_id") REFERENCES "public"."countries"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "country_serviceability" ADD CONSTRAINT "country_serviceability_updated_by_profiles_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "partner_store_locations" ADD CONSTRAINT "partner_store_locations_partner_store_id_partner_stores_id_fk" FOREIGN KEY ("partner_store_id") REFERENCES "public"."partner_stores"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "partner_store_locations" ADD CONSTRAINT "partner_store_locations_country_id_countries_id_fk" FOREIGN KEY ("country_id") REFERENCES "public"."countries"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "countries_name_idx" ON "countries" USING btree ("name");--> statement-breakpoint
CREATE INDEX "country_serviceability_status_idx" ON "country_serviceability" USING btree ("status");--> statement-breakpoint
CREATE INDEX "partner_store_locations_store_idx" ON "partner_store_locations" USING btree ("partner_store_id");--> statement-breakpoint
CREATE INDEX "partner_store_locations_country_idx" ON "partner_store_locations" USING btree ("country_id");--> statement-breakpoint
CREATE INDEX "partner_store_locations_status_idx" ON "partner_store_locations" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "partner_store_locations_primary_idx" ON "partner_store_locations" USING btree ("partner_store_id") WHERE "partner_store_locations"."is_primary" = true;--> statement-breakpoint
CREATE INDEX "partner_stores_status_idx" ON "partner_stores" USING btree ("status");--> statement-breakpoint
CREATE INDEX "partner_stores_name_idx" ON "partner_stores" USING btree ("name");