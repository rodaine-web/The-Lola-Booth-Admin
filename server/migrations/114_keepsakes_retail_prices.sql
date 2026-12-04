UPDATE keepsakes_products
SET retail_cents = 5999
WHERE catalogue_key = 'metal-print' AND retired_at IS NULL;

UPDATE keepsakes_book_variants
SET retail_cents = 14999, size = '8×8', provider = 'WHCC', provider_product_id = NULL,
    specification = '{}', evidence = '{}', provider_cost_cents = NULL, verified_at = NULL,
    updated_at = now()
WHERE kind = 'BOOK' AND cover = 'Hardcover' AND status = 'DRAFT' AND provider = 'GELATO';

UPDATE keepsakes_book_variants
SET retail_cents = 49999, updated_at = now()
WHERE kind = 'ALBUM' AND size = '10×10' AND status = 'DRAFT';
