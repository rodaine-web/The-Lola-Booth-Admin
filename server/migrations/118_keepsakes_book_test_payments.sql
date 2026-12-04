CREATE TABLE keepsakes_book_test_payments (
 draft_id uuid NOT NULL REFERENCES keepsakes_book_drafts(id),
 revision int NOT NULL,
 stripe_session_id text NOT NULL UNIQUE,
 checkout_url text NOT NULL,
 subtotal_cents integer NOT NULL CHECK (subtotal_cents > 0),
 shipping_cents integer NOT NULL CHECK (shipping_cents >= 0),
 address_ciphertext jsonb NOT NULL,
 PRIMARY KEY (draft_id, revision)
);
