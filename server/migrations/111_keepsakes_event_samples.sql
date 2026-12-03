CREATE TABLE keepsakes_event_samples (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 album_id uuid NOT NULL REFERENCES gallery_albums(id) ON DELETE CASCADE,
 product text NOT NULL,
 slot integer NOT NULL CHECK (slot BETWEEN 1 AND 6),
 orientation text NOT NULL CHECK (orientation IN ('portrait','landscape','square')),
 photo_count integer NOT NULL CHECK (photo_count BETWEEN 1 AND 4),
 label text NOT NULL DEFAULT '',
 artwork bytea NOT NULL,
 enabled boolean NOT NULL DEFAULT true,
 revision uuid NOT NULL DEFAULT gen_random_uuid(),
 UNIQUE (album_id, product, slot)
);
