-- PNG IHDR stores width and height as four-byte, big-endian integers.
-- Compare the raw bytes to classify existing artwork without decoding it.
WITH oriented AS (
  SELECT album_id, variant,
    CASE
      WHEN substring(artwork FROM 17 FOR 4) < substring(artwork FROM 21 FOR 4) THEN 'portrait'
      WHEN substring(artwork FROM 17 FOR 4) > substring(artwork FROM 21 FOR 4) THEN 'landscape'
    END AS orientation
  FROM keepsakes_event_layouts
  WHERE variant NOT LIKE '%:%'
    AND substring(artwork FROM 1 FOR 8) = decode('89504e470d0a1a0a', 'hex')
    AND octet_length(artwork) >= 24
)
UPDATE keepsakes_event_layouts AS layout
SET variant = oriented.variant || ':' || oriented.orientation
FROM oriented
WHERE layout.album_id = oriented.album_id
  AND layout.variant = oriented.variant
  AND oriented.orientation IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM keepsakes_event_layouts AS target
    WHERE target.album_id = layout.album_id
      AND target.variant = oriented.variant || ':' || oriented.orientation
  );

UPDATE keepsakes_event_layouts AS layout
SET variant = left(layout.variant, -2)
WHERE layout.variant ~ ':(portrait|landscape):1$'
  AND NOT EXISTS (
    SELECT 1 FROM keepsakes_event_layouts AS target
    WHERE target.album_id = layout.album_id
      AND target.variant = left(layout.variant, -2)
  );
