CREATE TABLE keepsakes_whcc_book_projects (
  draft_id uuid NOT NULL,
  revision integer NOT NULL,
  configured_product_id text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (draft_id, revision),
  FOREIGN KEY (draft_id, revision) REFERENCES keepsakes_book_revisions(draft_id, revision)
);
