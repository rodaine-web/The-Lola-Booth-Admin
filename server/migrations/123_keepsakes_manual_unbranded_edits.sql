ALTER TABLE keepsakes_gallery_settings
  ADD COLUMN manual_unbranded_edits boolean NOT NULL DEFAULT false;

UPDATE keepsakes_gallery_settings
SET manual_unbranded_edits = true,
    product_ids = ARRAY(
      SELECT DISTINCT id
      FROM unnest(product_ids || ARRAY(
        SELECT id FROM keepsakes_products
        WHERE catalogue_key = 'edited-photo' AND retired_at IS NULL
      )) AS allowed(id)
    )
WHERE album_id = '1c011aca-0b67-4f40-a4c3-ec4e77348f41'
  AND enabled AND branded_merchandise;
