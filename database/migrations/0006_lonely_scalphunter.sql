
CREATE TYPE "public"."financial_account_type" AS ENUM('asset', 'liability', 'equity', 'revenue', 'expense');--> statement-breakpoint
CREATE TYPE "public"."ledger_entry_direction" AS ENUM('debit', 'credit');--> statement-breakpoint
CREATE TYPE "public"."ledger_transaction_status" AS ENUM('draft', 'posted');--> statement-breakpoint
CREATE TYPE "public"."ledger_transaction_type" AS ENUM('wallet_deposit', 'wallet_withdrawal', 'entitlement_purchase', 'sale_settlement', 'platform_fee', 'refund', 'adjustment', 'reversal');--> statement-breakpoint
CREATE TYPE "public"."wallet_account_status" AS ENUM('active', 'frozen', 'closed');--> statement-breakpoint

CREATE TABLE "financial_accounts" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
    "code" text NOT NULL,
    "name" text NOT NULL,
    "account_type" "financial_account_type" NOT NULL,
    "currency" text DEFAULT 'USDT' NOT NULL,
    "is_system_account" boolean DEFAULT false NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT "financial_accounts_code_unique" UNIQUE("code"),
    CONSTRAINT "financial_accounts_currency_check" CHECK ("financial_accounts"."currency" = 'USDT')
);
--> statement-breakpoint

CREATE TABLE "ledger_entries" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
    "transaction_id" uuid NOT NULL,
    "financial_account_id" uuid NOT NULL,
    "direction" "ledger_entry_direction" NOT NULL,
    "amount" numeric(20, 8) NOT NULL,
    "currency" text DEFAULT 'USDT' NOT NULL,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT "ledger_entries_amount_positive_check" CHECK ("ledger_entries"."amount" > 0),
    CONSTRAINT "ledger_entries_currency_check" CHECK ("ledger_entries"."currency" = 'USDT')
);
--> statement-breakpoint

CREATE TABLE "ledger_transactions" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
    "transaction_number" text NOT NULL,
    "transaction_type" "ledger_transaction_type" NOT NULL,
    "status" "ledger_transaction_status" DEFAULT 'draft' NOT NULL,
    "idempotency_key" text NOT NULL,
    "reference_type" text,
    "reference_id" text,
    "description" text,
    "created_by" uuid,
    "posted_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT "ledger_transactions_transaction_number_unique" UNIQUE("transaction_number"),
    CONSTRAINT "ledger_transactions_idempotency_key_unique" UNIQUE("idempotency_key")
);
--> statement-breakpoint

CREATE TABLE "wallet_accounts" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
    "user_id" uuid NOT NULL,
    "financial_account_id" uuid NOT NULL,
    "currency" text DEFAULT 'USDT' NOT NULL,
    "status" "wallet_account_status" DEFAULT 'active' NOT NULL,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT "wallet_accounts_user_id_unique" UNIQUE("user_id"),
    CONSTRAINT "wallet_accounts_financial_account_id_unique" UNIQUE("financial_account_id"),
    CONSTRAINT "wallet_accounts_currency_check" CHECK ("wallet_accounts"."currency" = 'USDT')
);
--> statement-breakpoint

ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_transaction_id_ledger_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."ledger_transactions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_financial_account_id_financial_accounts_id_fk" FOREIGN KEY ("financial_account_id") REFERENCES "public"."financial_accounts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger_transactions" ADD CONSTRAINT "ledger_transactions_created_by_profiles_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wallet_accounts" ADD CONSTRAINT "wallet_accounts_user_id_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wallet_accounts" ADD CONSTRAINT "wallet_accounts_financial_account_id_financial_accounts_id_fk" FOREIGN KEY ("financial_account_id") REFERENCES "public"."financial_accounts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint

CREATE INDEX "financial_accounts_type_idx" ON "financial_accounts" USING btree ("account_type");--> statement-breakpoint
CREATE INDEX "financial_accounts_active_idx" ON "financial_accounts" USING btree ("is_active");--> statement-breakpoint
CREATE INDEX "ledger_entries_transaction_idx" ON "ledger_entries" USING btree ("transaction_id");--> statement-breakpoint
CREATE INDEX "ledger_entries_account_idx" ON "ledger_entries" USING btree ("financial_account_id");--> statement-breakpoint
CREATE INDEX "ledger_entries_account_created_idx" ON "ledger_entries" USING btree ("financial_account_id","created_at");--> statement-breakpoint
CREATE INDEX "ledger_transactions_type_idx" ON "ledger_transactions" USING btree ("transaction_type");--> statement-breakpoint
CREATE INDEX "ledger_transactions_status_idx" ON "ledger_transactions" USING btree ("status");--> statement-breakpoint
CREATE INDEX "ledger_transactions_reference_idx" ON "ledger_transactions" USING btree ("reference_type","reference_id");--> statement-breakpoint
CREATE INDEX "ledger_transactions_created_at_idx" ON "ledger_transactions" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "wallet_accounts_status_idx" ON "wallet_accounts" USING btree ("status");
--> statement-breakpoint

CREATE OR REPLACE FUNCTION public.protect_ledger_transaction()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
    v_entry_count bigint;
    v_total_debits numeric(30, 8);
    v_total_credits numeric(30, 8);
BEGIN
    IF TG_OP = 'INSERT' THEN
        IF NEW.status <> 'draft' OR NEW.posted_at IS NOT NULL THEN
            RAISE EXCEPTION 'Ledger transactions must be created as drafts';
        END IF;

        RETURN NEW;
    END IF;

    IF TG_OP = 'DELETE' THEN
        IF OLD.status = 'posted' THEN
            RAISE EXCEPTION 'Posted ledger transactions cannot be deleted';
        END IF;

        RETURN OLD;
    END IF;

    IF OLD.status = 'posted' THEN
        RAISE EXCEPTION 'Posted ledger transactions are immutable';
    END IF;

    IF NEW.id IS DISTINCT FROM OLD.id THEN
        RAISE EXCEPTION 'Ledger transaction IDs cannot be changed';
    END IF;

    IF OLD.status = 'draft' AND NEW.status = 'posted' THEN
        SELECT
            COUNT(*),
            COALESCE(SUM(amount) FILTER (WHERE direction = 'debit'), 0),
            COALESCE(SUM(amount) FILTER (WHERE direction = 'credit'), 0)
        INTO
            v_entry_count,
            v_total_debits,
            v_total_credits
        FROM public.ledger_entries
        WHERE transaction_id = OLD.id;

        IF v_entry_count < 2 THEN
            RAISE EXCEPTION 'A ledger transaction requires at least two entries';
        END IF;

        IF v_total_debits <= 0 OR v_total_debits <> v_total_credits THEN
            RAISE EXCEPTION
                'Ledger transaction is unbalanced. Debits: %, Credits: %',
                v_total_debits,
                v_total_credits;
        END IF;

        NEW.posted_at := now();

    ELSIF NEW.status <> 'draft' THEN
        RAISE EXCEPTION 'Invalid ledger transaction status transition';
    ELSE
        NEW.posted_at := NULL;
    END IF;

    RETURN NEW;
END;
$$;
--> statement-breakpoint

CREATE TRIGGER ledger_transactions_protect
BEFORE INSERT OR UPDATE OR DELETE
ON public.ledger_transactions
FOR EACH ROW
EXECUTE FUNCTION public.protect_ledger_transaction();
--> statement-breakpoint

CREATE OR REPLACE FUNCTION public.protect_ledger_entry()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
    v_transaction_status public.ledger_transaction_status;
BEGIN
    IF TG_OP = 'UPDATE' AND NEW.transaction_id IS DISTINCT FROM OLD.transaction_id THEN
        RAISE EXCEPTION 'Ledger entries cannot be moved between transactions';
    END IF;

    IF TG_OP = 'DELETE' THEN
        SELECT status
        INTO v_transaction_status
        FROM public.ledger_transactions
        WHERE id = OLD.transaction_id
        FOR UPDATE;
    ELSE
        SELECT status
        INTO v_transaction_status
        FROM public.ledger_transactions
        WHERE id = NEW.transaction_id
        FOR UPDATE;
    END IF;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Parent ledger transaction does not exist';
    END IF;

    IF v_transaction_status = 'posted' THEN
        RAISE EXCEPTION 'Entries belonging to posted transactions are immutable';
    END IF;

    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    END IF;

    RETURN NEW;
END;
$$;
--> statement-breakpoint

CREATE TRIGGER ledger_entries_protect
BEFORE INSERT OR UPDATE OR DELETE
ON public.ledger_entries
FOR EACH ROW
EXECUTE FUNCTION public.protect_ledger_entry();
