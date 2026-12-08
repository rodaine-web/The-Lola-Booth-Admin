ALTER TABLE gallery_session_assets
  ADD COLUMN paired_original_media_id uuid,
  ADD FOREIGN KEY (paired_original_media_id, album_id) REFERENCES gallery_media(id, album_id) ON DELETE SET NULL (paired_original_media_id);
