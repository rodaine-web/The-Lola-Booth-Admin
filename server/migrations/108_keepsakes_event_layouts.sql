CREATE TABLE keepsakes_event_layouts (
  album_id uuid NOT NULL REFERENCES gallery_albums(id) ON DELETE CASCADE,
  variant text NOT NULL,
  artwork bytea NOT NULL,
  windows jsonb NOT NULL,
  revision uuid NOT NULL DEFAULT gen_random_uuid(),
  approved_at timestamptz,
  PRIMARY KEY (album_id, variant)
);
