CREATE TABLE gallery_sms_marketing_consents (
  album_id uuid NOT NULL REFERENCES gallery_albums(id) ON DELETE CASCADE,
  contact_hash text NOT NULL,
  source_name text NOT NULL,
  source_digest text NOT NULL,
  recorded_by uuid NOT NULL REFERENCES users(id),
  recorded_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (album_id, contact_hash)
);
