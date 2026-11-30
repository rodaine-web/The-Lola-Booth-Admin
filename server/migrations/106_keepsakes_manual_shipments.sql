CREATE TABLE keepsakes_manual_shipments (
 order_id uuid PRIMARY KEY REFERENCES keepsakes_orders(id),
 tracking jsonb NOT NULL, item_indices integer[] NOT NULL,
 shipped_at timestamptz NOT NULL DEFAULT now(), delivered_at timestamptz,
 created_by uuid REFERENCES users(id), delivered_by uuid REFERENCES users(id)
);
