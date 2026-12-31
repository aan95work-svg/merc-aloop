
-- MercaLoop: manual reseller wallet withdrawals.
-- Migration 0012. Apply manually in Supabase SQL Editor.

CREATE TYPE public.wallet_withdrawal_status AS ENUM (
  'pending',
  'under_review',
  'approved',
  'processing',
  'on_hold',
  'completed',
  'rejected'
);

-- Separate accounting accounts for reserved withdrawals and outgoing payments.
INSERT INTO public.financial_accounts (
  code,
  name,
  account_type,
  currency,
  is_system_account,
  is_active
)
VALUES
  (
    'WITHDRAWAL-RESERVE-USDT',
    'Reseller wallet withdrawal reserve',
    'liability',
    'USDT',
    true,
    true
  ),
  (
    'WITHDRAWAL-PAYOUT-CLEARING-USDT',
    'Reseller withdrawal payout clearing',
    'asset',
    'USDT',
    true,
    true
  )
ON CONFLICT (code) DO NOTHING;

-- Separate permissions for reviewing requests and confirming payments.
INSERT INTO public.permissions (name, permission_key, description)
VALUES
  (
    'Review wallet withdrawals',
    'wallet_withdrawal.review',
    'Review, approve, hold, or reject reseller wallet withdrawal requests.'
  ),
  (
    'Confirm wallet withdrawal payments',
    'wallet_withdrawal.pay',
    'Record and confirm an actual reseller wallet withdrawal payment.'
  )
ON CONFLICT (permission_key) DO NOTHING;

CREATE TABLE public.wallet_withdrawal_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  request_number text NOT NULL UNIQUE,

  reseller_user_id uuid NOT NULL
    REFERENCES public.profiles(id)
    ON DELETE RESTRICT,

  wallet_account_id uuid NOT NULL
    REFERENCES public.wallet_accounts(id)
    ON DELETE RESTRICT,

  amount_usdt numeric(20, 8) NOT NULL,

  withdrawal_method text NOT NULL,

  -- Crypto withdrawal details. MercaLoop supports USDT only.
  crypto_network text,
  destination_wallet_address text,

  -- International bank withdrawal details.
  bank_country_id uuid
    REFERENCES public.countries(id)
    ON DELETE RESTRICT,

  beneficiary_name text,
  bank_name text,
  bank_account_number text,
  bank_iban text,
  bank_swift_bic text,
  bank_address text,
  bank_additional_details text,

  status public.wallet_withdrawal_status
    NOT NULL DEFAULT 'pending',

  idempotency_key text NOT NULL,

  -- Ledger transaction that moved funds from the user's wallet
  -- into the withdrawal reserve when the request was submitted.
  reservation_ledger_transaction_id uuid NOT NULL UNIQUE
    REFERENCES public.ledger_transactions(id)
    ON DELETE RESTRICT,

  -- Ledger transaction that returns reserved funds after rejection.
  release_ledger_transaction_id uuid UNIQUE
    REFERENCES public.ledger_transactions(id)
    ON DELETE RESTRICT,

  -- Ledger transaction that records the confirmed outgoing payment.
  payout_ledger_transaction_id uuid UNIQUE
    REFERENCES public.ledger_transactions(id)
    ON DELETE RESTRICT,

  reviewed_by uuid
    REFERENCES public.profiles(id)
    ON DELETE SET NULL,

  reviewed_at timestamptz,
  review_reason text,

  -- Actual payment confirmation details.
  payout_transaction_hash text,
  payout_reference text,
  payout_local_amount numeric(20, 8),
  payout_local_currency text,
  payout_exchange_rate numeric(20, 12),
  payout_proof_storage_path text,

  completed_by uuid
    REFERENCES public.profiles(id)
    ON DELETE SET NULL,

  completed_at timestamptz,

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT wallet_withdrawal_amount_positive_check
    CHECK (amount_usdt > 0),

  CONSTRAINT wallet_withdrawal_method_check
    CHECK (withdrawal_method IN ('crypto', 'bank_transfer')),

  CONSTRAINT wallet_withdrawal_crypto_details_check
    CHECK (
      (
        withdrawal_method = 'crypto'
        AND crypto_network IN ('TRC20', 'BEP20')
        AND destination_wallet_address IS NOT NULL
        AND length(trim(destination_wallet_address)) > 0
        AND bank_country_id IS NULL
        AND beneficiary_name IS NULL
        AND bank_name IS NULL
        AND bank_account_number IS NULL
        AND bank_iban IS NULL
        AND bank_swift_bic IS NULL
        AND bank_address IS NULL
        AND bank_additional_details IS NULL
      )
      OR
      (
        withdrawal_method = 'bank_transfer'
        AND crypto_network IS NULL
        AND destination_wallet_address IS NULL
        AND bank_country_id IS NOT NULL
        AND beneficiary_name IS NOT NULL
        AND length(trim(beneficiary_name)) > 0
        AND bank_name IS NOT NULL
        AND length(trim(bank_name)) > 0
        AND (
          (bank_account_number IS NOT NULL AND length(trim(bank_account_number)) > 0)
          OR
          (bank_iban IS NOT NULL AND length(trim(bank_iban)) > 0)
        )
      )
    ),

  CONSTRAINT wallet_withdrawal_bank_swift_format_check
    CHECK (
      bank_swift_bic IS NULL
      OR bank_swift_bic ~ '^[A-Za-z0-9]{8}([A-Za-z0-9]{3})?$'
    ),

  CONSTRAINT wallet_withdrawal_local_amount_check
    CHECK (
      payout_local_amount IS NULL
      OR payout_local_amount > 0
    ),

  CONSTRAINT wallet_withdrawal_local_currency_check
    CHECK (
      payout_local_currency IS NULL
      OR payout_local_currency ~ '^[A-Z]{3}$'
    ),

  CONSTRAINT wallet_withdrawal_exchange_rate_check
    CHECK (
      payout_exchange_rate IS NULL
      OR payout_exchange_rate > 0
    ),

  CONSTRAINT wallet_withdrawal_review_state_check
    CHECK (
      (
        status = 'pending'
        AND reviewed_by IS NULL
        AND reviewed_at IS NULL
        AND release_ledger_transaction_id IS NULL
        AND payout_ledger_transaction_id IS NULL
        AND completed_by IS NULL
        AND completed_at IS NULL
      )
      OR
      (
        status IN (
          'under_review',
          'approved',
          'processing',
          'on_hold'
        )
        AND reviewed_by IS NOT NULL
        AND reviewed_at IS NOT NULL
        AND release_ledger_transaction_id IS NULL
        AND payout_ledger_transaction_id IS NULL
        AND completed_by IS NULL
        AND completed_at IS NULL
      )
      OR
      (
        status = 'rejected'
        AND reviewed_by IS NOT NULL
        AND reviewed_at IS NOT NULL
        AND review_reason IS NOT NULL
        AND length(trim(review_reason)) > 0
        AND release_ledger_transaction_id IS NOT NULL
        AND payout_ledger_transaction_id IS NULL
        AND completed_by IS NULL
        AND completed_at IS NULL
      )
      OR
      (
        status = 'completed'
        AND reviewed_by IS NOT NULL
        AND reviewed_at IS NOT NULL
        AND payout_ledger_transaction_id IS NOT NULL
        AND release_ledger_transaction_id IS NULL
        AND completed_by IS NOT NULL
        AND completed_at IS NOT NULL
      )
    ),

  CONSTRAINT wallet_withdrawal_completion_payment_details_check
    CHECK (
      status <> 'completed'
      OR
      (
        withdrawal_method = 'crypto'
        AND payout_transaction_hash IS NOT NULL
        AND length(trim(payout_transaction_hash)) > 0
        AND payout_local_amount IS NULL
        AND payout_local_currency IS NULL
        AND payout_exchange_rate IS NULL
      )
      OR
      (
        withdrawal_method = 'bank_transfer'
        AND payout_local_amount IS NOT NULL
        AND payout_local_currency IS NOT NULL
        AND payout_exchange_rate IS NOT NULL
      )
    )
);

CREATE UNIQUE INDEX wallet_withdrawal_reseller_idempotency_idx
  ON public.wallet_withdrawal_requests (reseller_user_id, idempotency_key);

CREATE UNIQUE INDEX wallet_withdrawal_crypto_tx_hash_idx
  ON public.wallet_withdrawal_requests (payout_transaction_hash)
  WHERE payout_transaction_hash IS NOT NULL;

CREATE INDEX wallet_withdrawal_reseller_created_idx
  ON public.wallet_withdrawal_requests (reseller_user_id, created_at DESC);

CREATE INDEX wallet_withdrawal_status_created_idx
  ON public.wallet_withdrawal_requests (status, created_at DESC);

CREATE INDEX wallet_withdrawal_reviewer_idx
  ON public.wallet_withdrawal_requests (reviewed_by);

CREATE INDEX wallet_withdrawal_bank_country_idx
  ON public.wallet_withdrawal_requests (bank_country_id);
