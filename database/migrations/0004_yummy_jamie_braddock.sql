CREATE TABLE "product_variant_country_prices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product_variant_id" uuid NOT NULL,
	"country_id" uuid NOT NULL,
	"price_usdt" numeric(20, 8) NOT NULL,
	"effective_from" timestamp with time zone NOT NULL,
	"effective_until" timestamp with time zone,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"internal_notes" text,
	CONSTRAINT "product_variant_country_prices_positive_check" CHECK ("product_variant_country_prices"."price_usdt" > 0),
	CONSTRAINT "product_variant_country_prices_dates_check" CHECK ("product_variant_country_prices"."effective_until" IS NULL OR "product_variant_country_prices"."effective_until" > "product_variant_country_prices"."effective_from")
);
--> statement-breakpoint
ALTER TABLE "product_variant_country_prices" ADD CONSTRAINT "product_variant_country_prices_product_variant_id_product_variants_id_fk" FOREIGN KEY ("product_variant_id") REFERENCES "public"."product_variants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_variant_country_prices" ADD CONSTRAINT "product_variant_country_prices_country_id_countries_id_fk" FOREIGN KEY ("country_id") REFERENCES "public"."countries"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_variant_country_prices" ADD CONSTRAINT "product_variant_country_prices_created_by_profiles_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "product_variant_country_prices_start_idx" ON "product_variant_country_prices" USING btree ("product_variant_id","country_id","effective_from");--> statement-breakpoint
CREATE UNIQUE INDEX "product_variant_country_prices_open_idx" ON "product_variant_country_prices" USING btree ("product_variant_id","country_id") WHERE "product_variant_country_prices"."effective_until" IS NULL;--> statement-breakpoint
CREATE INDEX "product_variant_country_prices_country_idx" ON "product_variant_country_prices" USING btree ("country_id");--> statement-breakpoint
CREATE INDEX "product_variant_country_prices_effective_idx" ON "product_variant_country_prices" USING btree ("effective_from","effective_until");