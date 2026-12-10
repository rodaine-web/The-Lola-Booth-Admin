CREATE TABLE gallery_sms_marketing_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  album_id uuid NOT NULL UNIQUE REFERENCES gallery_albums(id) ON DELETE CASCADE,
  template text NOT NULL,
  source_digest text NOT NULL,
  audience jsonb NOT NULL CHECK (jsonb_typeof(audience)='array'),
  state text NOT NULL DEFAULT 'HELD' CHECK (state IN ('HELD','RELEASED')),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  released_by uuid,
  released_at timestamptz,
  released_count integer NOT NULL DEFAULT 0 CHECK (released_count >= 0),
  CHECK ((state='HELD' AND released_by IS NULL AND released_at IS NULL AND released_count=0)
    OR (state='RELEASED' AND released_by IS NOT NULL AND released_at IS NOT NULL AND released_count>0))
);
ALTER TABLE gallery_notification_deliveries
  ADD COLUMN marketing_campaign_id uuid REFERENCES gallery_sms_marketing_campaigns(id) ON DELETE SET NULL;
CREATE INDEX gallery_notification_deliveries_marketing_campaign_idx
  ON gallery_notification_deliveries(marketing_campaign_id) WHERE marketing_campaign_id IS NOT NULL;
