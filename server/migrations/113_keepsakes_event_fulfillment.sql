CREATE TABLE keepsakes_event_fulfillment_fronts (
 order_id uuid NOT NULL REFERENCES keepsakes_orders(id) ON DELETE CASCADE,
 item_index integer NOT NULL CHECK (item_index BETWEEN 0 AND 29),
 revision uuid NOT NULL DEFAULT gen_random_uuid(),
 artwork bytea NOT NULL,
 PRIMARY KEY (order_id,item_index)
);
