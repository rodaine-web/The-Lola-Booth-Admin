CREATE TABLE keepsakes_book_proofs (
 draft_id uuid NOT NULL,
 revision integer NOT NULL,
 version integer NOT NULL CHECK (version BETWEEN 1 AND 2),
 storage_provider text NOT NULL,
 storage_key text NOT NULL UNIQUE,
 size_bytes integer NOT NULL CHECK (size_bytes > 0),
 checksum text NOT NULL,
 response text CHECK (response IN ('APPROVED','REVISION_REQUESTED')),
 revision_note text,
 created_at timestamptz NOT NULL DEFAULT now(),
 responded_at timestamptz,
 PRIMARY KEY (draft_id, revision, version),
 FOREIGN KEY (draft_id, revision) REFERENCES keepsakes_book_revisions(draft_id, revision)
);

ALTER TABLE keepsakes_whcc_book_projects
 ADD COLUMN sandbox_submission_id text UNIQUE;
