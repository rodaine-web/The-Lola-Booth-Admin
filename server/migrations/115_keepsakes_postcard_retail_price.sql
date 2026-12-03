UPDATE keepsakes_products
SET retail_cents = 999, updated_at = now()
WHERE catalogue_key = 'postcard'
  AND provider = 'LOB'
  AND retired_at IS NULL
  AND retail_cents IS NULL;
