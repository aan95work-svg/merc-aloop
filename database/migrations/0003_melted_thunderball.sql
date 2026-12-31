CREATE TYPE "public"."partner_product_availability_status" AS ENUM('unverified', 'available', 'limited', 'unavailable', 'confirmation_required');--> statement-breakpoint
CREATE TABLE "partner_product_availability" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"partner_store_location_id" uuid NOT NULL,
	"product_variant_id" uuid NOT NULL,
	"status" "partner_product_availability_status" DEFAULT 'unverified' NOT NULL,
	"last_checked_at" timestamp with time zone,
	"last_checked_by" uuid,
	"internal_notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "partner_product_availability" ADD CONSTRAINT "partner_product_availability_partner_store_location_id_partner_store_locations_id_fk" FOREIGN KEY ("partner_store_location_id") REFERENCES "public"."partner_store_locations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "partner_product_availability" ADD CONSTRAINT "partner_product_availability_product_variant_id_product_variants_id_fk" FOREIGN KEY ("product_variant_id") REFERENCES "public"."product_variants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "partner_product_availability" ADD CONSTRAINT "partner_product_availability_last_checked_by_profiles_id_fk" FOREIGN KEY ("last_checked_by") REFERENCES "public"."profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "partner_product_availability_location_variant_idx" ON "partner_product_availability" USING btree ("partner_store_location_id","product_variant_id");--> statement-breakpoint
CREATE INDEX "partner_product_availability_status_idx" ON "partner_product_availability" USING btree ("status");--> statement-breakpoint
CREATE INDEX "partner_product_availability_checked_at_idx" ON "partner_product_availability" USING btree ("last_checked_at");--> statement-breakpoint
CREATE INDEX "partner_product_availability_variant_idx" ON "partner_product_availability" USING btree ("product_variant_id");