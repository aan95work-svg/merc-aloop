CREATE TYPE "public"."wallet_deposit_request_status" AS ENUM('pending', 'approved', 'rejected');--> statement-breakpoint
CREATE TABLE "wallet_deposit_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"request_number" text NOT NULL,
	"reseller_user_id" uuid NOT NULL,
	"wallet_account_id" uuid NOT NULL,
	"amount_usdt" numeric(20, 8) NOT NULL,
	"payment_method" text NOT NULL,
	"payment_reference" text,
	"proof_storage_path" text NOT NULL,
	"status" "wallet_deposit_request_status" DEFAULT 'pending' NOT NULL,
	"idempotency_key" text NOT NULL,
	"reviewed_by" uuid,
	"reviewed_at" timestamp with time zone,
	"review_reason" text,
	"ledger_transaction_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "wallet_deposit_requests_request_number_unique" UNIQUE("request_number"),
	CONSTRAINT "wallet_deposit_requests_ledger_transaction_id_unique" UNIQUE("ledger_transaction_id"),
	CONSTRAINT "wallet_deposit_requests_amount_positive_check" CHECK ("wallet_deposit_requests"."amount_usdt" > 0),
	CONSTRAINT "wallet_deposit_requests_payment_method_not_empty_check" CHECK (length(trim("wallet_deposit_requests"."payment_method")) > 0),
	CONSTRAINT "wallet_deposit_requests_payment_reference_not_empty_check" CHECK ("wallet_deposit_requests"."payment_reference" IS NULL OR length(trim("wallet_deposit_requests"."payment_reference")) > 0),
	CONSTRAINT "wallet_deposit_requests_proof_path_not_empty_check" CHECK (length(trim("wallet_deposit_requests"."proof_storage_path")) > 0),
	CONSTRAINT "wallet_deposit_requests_review_state_check" CHECK (
        (
          "wallet_deposit_requests"."status" = 'pending'
          AND "wallet_deposit_requests"."reviewed_by" IS NULL
          AND "wallet_deposit_requests"."reviewed_at" IS NULL
          AND "wallet_deposit_requests"."ledger_transaction_id" IS NULL
        )
        OR
        (
          "wallet_deposit_requests"."status" = 'approved'
          AND "wallet_deposit_requests"."reviewed_by" IS NOT NULL
          AND "wallet_deposit_requests"."reviewed_at" IS NOT NULL
          AND "wallet_deposit_requests"."ledger_transaction_id" IS NOT NULL
        )
        OR
        (
          "wallet_deposit_requests"."status" = 'rejected'
          AND "wallet_deposit_requests"."reviewed_by" IS NOT NULL
          AND "wallet_deposit_requests"."reviewed_at" IS NOT NULL
          AND "wallet_deposit_requests"."ledger_transaction_id" IS NULL
          AND "wallet_deposit_requests"."review_reason" IS NOT NULL
          AND length(trim("wallet_deposit_requests"."review_reason")) > 0
        )
      )
);
--> statement-breakpoint
ALTER TABLE "wallet_deposit_requests" ADD CONSTRAINT "wallet_deposit_requests_reseller_user_id_profiles_id_fk" FOREIGN KEY ("reseller_user_id") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wallet_deposit_requests" ADD CONSTRAINT "wallet_deposit_requests_wallet_account_id_wallet_accounts_id_fk" FOREIGN KEY ("wallet_account_id") REFERENCES "public"."wallet_accounts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wallet_deposit_requests" ADD CONSTRAINT "wallet_deposit_requests_reviewed_by_profiles_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wallet_deposit_requests" ADD CONSTRAINT "wallet_deposit_requests_ledger_transaction_id_ledger_transactions_id_fk" FOREIGN KEY ("ledger_transaction_id") REFERENCES "public"."ledger_transactions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "wallet_deposit_requests_reseller_idempotency_idx" ON "wallet_deposit_requests" USING btree ("reseller_user_id","idempotency_key");--> statement-breakpoint
CREATE UNIQUE INDEX "wallet_deposit_requests_method_reference_idx" ON "wallet_deposit_requests" USING btree ("payment_method","payment_reference") WHERE "wallet_deposit_requests"."payment_reference" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "wallet_deposit_requests_reseller_created_idx" ON "wallet_deposit_requests" USING btree ("reseller_user_id","created_at");--> statement-breakpoint
CREATE INDEX "wallet_deposit_requests_status_created_idx" ON "wallet_deposit_requests" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "wallet_deposit_requests_reviewer_idx" ON "wallet_deposit_requests" USING btree ("reviewed_by");