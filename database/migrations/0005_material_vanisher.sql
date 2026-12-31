CREATE TYPE "public"."reseller_entitlement_movement_type" AS ENUM('purchase', 'reserve', 'release', 'consume', 'adjustment_increase', 'adjustment_decrease');--> statement-breakpoint
CREATE TYPE "public"."reseller_entitlement_purchase_status" AS ENUM('pending_payment', 'completed', 'failed', 'cancelled');--> statement-breakpoint
CREATE TABLE "reseller_entitlement_lots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"purchase_item_id" uuid NOT NULL,
	"reseller_user_id" uuid NOT NULL,
	"product_variant_id" uuid NOT NULL,
	"country_id" uuid NOT NULL,
	"purchased_quantity" integer NOT NULL,
	"available_quantity" integer DEFAULT 0 NOT NULL,
	"reserved_quantity" integer DEFAULT 0 NOT NULL,
	"consumed_quantity" integer DEFAULT 0 NOT NULL,
	"adjusted_quantity" integer DEFAULT 0 NOT NULL,
	"unit_cost_usdt" numeric(20, 8) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reseller_entitlement_lots_purchase_item_id_unique" UNIQUE("purchase_item_id"),
	CONSTRAINT "reseller_entitlement_lots_purchased_quantity_check" CHECK ("reseller_entitlement_lots"."purchased_quantity" > 0),
	CONSTRAINT "reseller_entitlement_lots_available_quantity_check" CHECK ("reseller_entitlement_lots"."available_quantity" >= 0),
	CONSTRAINT "reseller_entitlement_lots_reserved_quantity_check" CHECK ("reseller_entitlement_lots"."reserved_quantity" >= 0),
	CONSTRAINT "reseller_entitlement_lots_consumed_quantity_check" CHECK ("reseller_entitlement_lots"."consumed_quantity" >= 0),
	CONSTRAINT "reseller_entitlement_lots_unit_cost_positive_check" CHECK ("reseller_entitlement_lots"."unit_cost_usdt" > 0),
	CONSTRAINT "reseller_entitlement_lots_quantity_balance_check" CHECK (
        "reseller_entitlement_lots"."available_quantity"
        + "reseller_entitlement_lots"."reserved_quantity"
        + "reseller_entitlement_lots"."consumed_quantity"
        = "reseller_entitlement_lots"."purchased_quantity" + "reseller_entitlement_lots"."adjusted_quantity"
      )
);
--> statement-breakpoint
CREATE TABLE "reseller_entitlement_movements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lot_id" uuid NOT NULL,
	"movement_type" "reseller_entitlement_movement_type" NOT NULL,
	"quantity" integer NOT NULL,
	"idempotency_key" text NOT NULL,
	"reference_type" text,
	"reference_id" text,
	"actor_user_id" uuid,
	"reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reseller_entitlement_movements_idempotency_key_unique" UNIQUE("idempotency_key"),
	CONSTRAINT "reseller_entitlement_movements_quantity_positive_check" CHECK ("reseller_entitlement_movements"."quantity" > 0),
	CONSTRAINT "reseller_entitlement_movements_adjustment_reason_check" CHECK (
        "reseller_entitlement_movements"."movement_type" NOT IN (
          'adjustment_increase',
          'adjustment_decrease'
        )
        OR (
          "reseller_entitlement_movements"."reason" IS NOT NULL
          AND length(trim("reseller_entitlement_movements"."reason")) > 0
        )
      )
);
--> statement-breakpoint
CREATE TABLE "reseller_entitlement_purchase_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"purchase_id" uuid NOT NULL,
	"product_variant_id" uuid NOT NULL,
	"country_id" uuid NOT NULL,
	"country_price_id" uuid,
	"quantity" integer NOT NULL,
	"unit_price_usdt" numeric(20, 8) NOT NULL,
	"line_total_usdt" numeric(20, 8) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reseller_entitlement_purchase_items_quantity_positive_check" CHECK ("reseller_entitlement_purchase_items"."quantity" > 0),
	CONSTRAINT "reseller_entitlement_purchase_items_unit_price_positive_check" CHECK ("reseller_entitlement_purchase_items"."unit_price_usdt" > 0),
	CONSTRAINT "reseller_entitlement_purchase_items_line_total_check" CHECK ("reseller_entitlement_purchase_items"."line_total_usdt" = "reseller_entitlement_purchase_items"."quantity" * "reseller_entitlement_purchase_items"."unit_price_usdt")
);
--> statement-breakpoint
CREATE TABLE "reseller_entitlement_purchases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reseller_user_id" uuid NOT NULL,
	"purchase_number" text NOT NULL,
	"status" "reseller_entitlement_purchase_status" DEFAULT 'pending_payment' NOT NULL,
	"idempotency_key" text NOT NULL,
	"total_amount_usdt" numeric(20, 8) NOT NULL,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reseller_entitlement_purchases_purchase_number_unique" UNIQUE("purchase_number"),
	CONSTRAINT "reseller_entitlement_purchases_total_positive_check" CHECK ("reseller_entitlement_purchases"."total_amount_usdt" > 0)
);
--> statement-breakpoint
ALTER TABLE "reseller_entitlement_lots" ADD CONSTRAINT "reseller_entitlement_lots_purchase_item_id_reseller_entitlement_purchase_items_id_fk" FOREIGN KEY ("purchase_item_id") REFERENCES "public"."reseller_entitlement_purchase_items"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reseller_entitlement_lots" ADD CONSTRAINT "reseller_entitlement_lots_reseller_user_id_profiles_id_fk" FOREIGN KEY ("reseller_user_id") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reseller_entitlement_lots" ADD CONSTRAINT "reseller_entitlement_lots_product_variant_id_product_variants_id_fk" FOREIGN KEY ("product_variant_id") REFERENCES "public"."product_variants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reseller_entitlement_lots" ADD CONSTRAINT "reseller_entitlement_lots_country_id_countries_id_fk" FOREIGN KEY ("country_id") REFERENCES "public"."countries"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reseller_entitlement_movements" ADD CONSTRAINT "reseller_entitlement_movements_lot_id_reseller_entitlement_lots_id_fk" FOREIGN KEY ("lot_id") REFERENCES "public"."reseller_entitlement_lots"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reseller_entitlement_movements" ADD CONSTRAINT "reseller_entitlement_movements_actor_user_id_profiles_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reseller_entitlement_purchase_items" ADD CONSTRAINT "reseller_entitlement_purchase_items_purchase_id_reseller_entitlement_purchases_id_fk" FOREIGN KEY ("purchase_id") REFERENCES "public"."reseller_entitlement_purchases"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reseller_entitlement_purchase_items" ADD CONSTRAINT "reseller_entitlement_purchase_items_product_variant_id_product_variants_id_fk" FOREIGN KEY ("product_variant_id") REFERENCES "public"."product_variants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reseller_entitlement_purchase_items" ADD CONSTRAINT "reseller_entitlement_purchase_items_country_id_countries_id_fk" FOREIGN KEY ("country_id") REFERENCES "public"."countries"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reseller_entitlement_purchase_items" ADD CONSTRAINT "reseller_entitlement_purchase_items_country_price_id_product_variant_country_prices_id_fk" FOREIGN KEY ("country_price_id") REFERENCES "public"."product_variant_country_prices"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reseller_entitlement_purchases" ADD CONSTRAINT "reseller_entitlement_purchases_reseller_user_id_profiles_id_fk" FOREIGN KEY ("reseller_user_id") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "reseller_entitlement_lots_reseller_idx" ON "reseller_entitlement_lots" USING btree ("reseller_user_id");--> statement-breakpoint
CREATE INDEX "reseller_entitlement_lots_variant_country_idx" ON "reseller_entitlement_lots" USING btree ("product_variant_id","country_id");--> statement-breakpoint
CREATE INDEX "reseller_entitlement_lots_available_idx" ON "reseller_entitlement_lots" USING btree ("reseller_user_id","country_id","product_variant_id","available_quantity");--> statement-breakpoint
CREATE INDEX "reseller_entitlement_movements_lot_created_idx" ON "reseller_entitlement_movements" USING btree ("lot_id","created_at");--> statement-breakpoint
CREATE INDEX "reseller_entitlement_movements_reference_idx" ON "reseller_entitlement_movements" USING btree ("reference_type","reference_id");--> statement-breakpoint
CREATE INDEX "reseller_entitlement_movements_actor_idx" ON "reseller_entitlement_movements" USING btree ("actor_user_id");--> statement-breakpoint
CREATE INDEX "reseller_entitlement_purchase_items_purchase_idx" ON "reseller_entitlement_purchase_items" USING btree ("purchase_id");--> statement-breakpoint
CREATE INDEX "reseller_entitlement_purchase_items_variant_country_idx" ON "reseller_entitlement_purchase_items" USING btree ("product_variant_id","country_id");--> statement-breakpoint
CREATE INDEX "reseller_entitlement_purchase_items_price_idx" ON "reseller_entitlement_purchase_items" USING btree ("country_price_id");--> statement-breakpoint
CREATE UNIQUE INDEX "reseller_entitlement_purchases_reseller_idempotency_idx" ON "reseller_entitlement_purchases" USING btree ("reseller_user_id","idempotency_key");--> statement-breakpoint
CREATE INDEX "reseller_entitlement_purchases_reseller_idx" ON "reseller_entitlement_purchases" USING btree ("reseller_user_id");--> statement-breakpoint
CREATE INDEX "reseller_entitlement_purchases_status_idx" ON "reseller_entitlement_purchases" USING btree ("status");--> statement-breakpoint
CREATE INDEX "reseller_entitlement_purchases_created_at_idx" ON "reseller_entitlement_purchases" USING btree ("created_at");
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.prevent_reseller_entitlement_movement_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Reseller entitlement movement history is append-only. Updates and deletions are prohibited.';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER reseller_entitlement_movements_immutable_trigger
BEFORE UPDATE OR DELETE
ON public.reseller_entitlement_movements
FOR EACH ROW
EXECUTE FUNCTION public.prevent_reseller_entitlement_movement_mutation();

--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.validate_reseller_entitlement_lot_creation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  purchase_item RECORD;
BEGIN
  SELECT
    pi.product_variant_id,
    pi.country_id,
    pi.quantity,
    pi.unit_price_usdt,
    p.reseller_user_id,
    p.status
  INTO purchase_item
  FROM public.reseller_entitlement_purchase_items pi
  INNER JOIN public.reseller_entitlement_purchases p
    ON p.id = pi.purchase_id
  WHERE pi.id = NEW.purchase_item_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'The entitlement purchase item does not exist.';
  END IF;

  IF purchase_item.status <> 'completed' THEN
    RAISE EXCEPTION 'Entitlement lots can only be created for completed purchases.';
  END IF;

  IF NEW.reseller_user_id IS DISTINCT FROM purchase_item.reseller_user_id
    OR NEW.product_variant_id IS DISTINCT FROM purchase_item.product_variant_id
    OR NEW.country_id IS DISTINCT FROM purchase_item.country_id
    OR NEW.purchased_quantity IS DISTINCT FROM purchase_item.quantity
    OR NEW.unit_cost_usdt IS DISTINCT FROM purchase_item.unit_price_usdt
  THEN
    RAISE EXCEPTION 'Entitlement lot details must match the completed purchase item.';
  END IF;

  IF NEW.available_quantity <> NEW.purchased_quantity
    OR NEW.reserved_quantity <> 0
    OR NEW.consumed_quantity <> 0
    OR NEW.adjusted_quantity <> 0
  THEN
    RAISE EXCEPTION 'A new entitlement lot must start with its full purchased quantity available.';
  END IF;

  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER reseller_entitlement_lots_validate_creation_trigger
BEFORE INSERT
ON public.reseller_entitlement_lots
FOR EACH ROW
EXECUTE FUNCTION public.validate_reseller_entitlement_lot_creation();
