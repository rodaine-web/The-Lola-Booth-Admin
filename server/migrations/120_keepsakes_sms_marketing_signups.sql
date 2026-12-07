CREATE TABLE IF NOT EXISTS keepsakes_sms_marketing_signups (
  contact_hash text PRIMARY KEY,
  contact_ciphertext jsonb NOT NULL,
  consent_text text NOT NULL,
  consent_version text NOT NULL,
  consent_source text NOT NULL,
  consented_at timestamptz NOT NULL DEFAULT now()
);
