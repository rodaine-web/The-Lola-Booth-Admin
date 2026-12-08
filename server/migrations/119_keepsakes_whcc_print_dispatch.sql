ALTER TABLE keepsakes_fulfillments
 ADD COLUMN whcc_configured_product_id text,
 ADD COLUMN whcc_dispatch_started_at timestamptz;
