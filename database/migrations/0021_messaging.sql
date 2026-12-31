-- MercaLoop messaging
-- Product chats and private customer/reseller support.

CREATE TYPE messaging_conversation_type AS ENUM (
  'product_chat',
  'support'
);

CREATE TYPE messaging_conversation_status AS ENUM (
  'open',
  'pending',
  'resolved'
);

CREATE TYPE messaging_requester_type AS ENUM (
  'customer',
  'reseller'
);

CREATE TYPE messaging_participant_role AS ENUM (
  'customer',
  'reseller',
  'support_agent'
);

CREATE TABLE messaging_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  type messaging_conversation_type NOT NULL,
  status messaging_conversation_status NOT NULL DEFAULT 'open',
  requester_user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
  requester_type messaging_requester_type NOT NULL,
  reseller_user_id uuid REFERENCES profiles(id) ON DELETE RESTRICT,
  shop_id uuid REFERENCES shops(id) ON DELETE RESTRICT,
  product_id uuid REFERENCES products(id) ON DELETE RESTRICT,
  product_variant_id uuid REFERENCES product_variants(id) ON DELETE RESTRICT,
  order_id uuid REFERENCES customer_orders(id) ON DELETE RESTRICT,
  subject text,
  last_message_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT messaging_conversation_type_fields_check CHECK (
    (
      type = 'product_chat'
      AND requester_type = 'customer'
      AND reseller_user_id IS NOT NULL
      AND shop_id IS NOT NULL
      AND product_id IS NOT NULL
      AND product_variant_id IS NOT NULL
    )
    OR
    (
      type = 'support'
      AND reseller_user_id IS NULL
      AND shop_id IS NULL
      AND product_id IS NULL
      AND product_variant_id IS NULL
    )
  )
);

CREATE INDEX messaging_conversations_requester_idx
  ON messaging_conversations(requester_user_id, status, updated_at);

CREATE INDEX messaging_conversations_reseller_idx
  ON messaging_conversations(reseller_user_id, status, updated_at);

CREATE INDEX messaging_conversations_shop_idx
  ON messaging_conversations(shop_id, created_at);

CREATE INDEX messaging_conversations_type_status_idx
  ON messaging_conversations(type, status, updated_at);

CREATE INDEX messaging_conversations_order_idx
  ON messaging_conversations(order_id);

CREATE TABLE messaging_conversation_participants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL
    REFERENCES messaging_conversations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
  role messaging_participant_role NOT NULL,
  last_read_at timestamptz,
  joined_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT messaging_participants_conversation_user_unique
    UNIQUE (conversation_id, user_id)
);

CREATE INDEX messaging_participants_user_idx
  ON messaging_conversation_participants(user_id, last_read_at);

CREATE TABLE messaging_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL
    REFERENCES messaging_conversations(id) ON DELETE CASCADE,
  sender_user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT messaging_messages_body_length_check
    CHECK (char_length(trim(body)) BETWEEN 1 AND 5000)
);

CREATE INDEX messaging_messages_conversation_created_idx
  ON messaging_messages(conversation_id, created_at);

CREATE INDEX messaging_messages_sender_idx
  ON messaging_messages(sender_user_id, created_at);
