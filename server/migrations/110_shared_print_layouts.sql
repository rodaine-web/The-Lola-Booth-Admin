-- Seed a shared slot from existing approved layouts. Keep the original artwork rows.
INSERT INTO keepsakes_event_layouts (album_id, variant, artwork, windows, approved_at)
SELECT DISTINCT ON (album_id, option)
  album_id, 'shared-print:' || option, artwork, windows, approved_at
FROM (
  SELECT album_id, variant, artwork, windows, approved_at,
         substring(variant FROM '^[^:]+:(.+)$') AS option
  FROM keepsakes_event_layouts
  WHERE approved_at IS NOT NULL
    AND variant ~ '^(framed-photo|jacketed-print|acrylic-display|premium-acrylic|metal-print):(portrait|landscape)(:[234])?$'
) AS previous
ORDER BY album_id, option, approved_at DESC, variant
ON CONFLICT DO NOTHING;
