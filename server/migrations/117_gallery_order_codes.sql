CREATE TABLE gallery_order_codes (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 gallery_grant_id uuid NOT NULL REFERENCES gallery_access_keys(id),
 workspace_grant_id uuid NOT NULL REFERENCES client_workspace_grants(id),
 kind text NOT NULL CHECK (kind IN ('BOOK','ALBUM')),
 email text NOT NULL,
 code_hash text NOT NULL,
 attempts int NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5),
 used_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL DEFAULT now() + interval '10 minutes'
);
CREATE INDEX gallery_order_codes_workspace_created ON gallery_order_codes(workspace_grant_id,created_at DESC);
