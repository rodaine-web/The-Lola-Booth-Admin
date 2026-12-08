import {query} from '../db/pool.js';
import {AppError} from '../utils/errors.js';
import {connectedDropboxGallery} from './dropbox-gallery-connection.js';

// The share CSV identifies a gallery asset and guest. It does not pair raw
// files with strip positions. Counterparts require an explicit session mapping.
export async function keepsakesDropboxSources(assets, {allowPairs = true} = {}) {
 const ids = [...new Set(assets.map(asset => asset.mediaId).filter(id => /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id || '')))];
 if (!assets.length) return [];
 const rows = ids.length ? (await query(`
  SELECT m.id, m.filename, m.source_metadata, x.branded, x.kind,
    anchor.id AS anchor_id,
    CASE WHEN x.branded THEN x.paired_original_media_id ELSE reverse.branded_id END AS counterpart_id
  FROM gallery_media m
  LEFT JOIN gallery_session_assets x ON x.media_id=m.id AND x.album_id=m.album_id
  LEFT JOIN gallery_photo_sessions s ON s.id=x.session_id AND s.album_id=x.album_id
  LEFT JOIN gallery_media anchor ON anchor.id=s.anchor_media_id AND anchor.album_id=s.album_id
    AND anchor.status<>'ARCHIVED' AND x.kind='EXTRACTED_CROP'
    AND m.source_metadata->>'extractedFrom'=anchor.id::text
  LEFT JOIN LATERAL (
    SELECT CASE WHEN count(*)=1 THEN (array_agg(b.media_id))[1] END AS branded_id
    FROM gallery_session_assets b WHERE b.session_id=x.session_id AND b.branded
      AND b.paired_original_media_id=m.id
  ) reverse ON x.branded=false
  WHERE m.id=ANY($1::uuid[]) AND m.status<>'ARCHIVED'`, [ids])).rows : [];

 const relevantIds = [...new Set(rows.flatMap(row => [row.id, row.anchor_id, allowPairs && row.counterpart_id]).filter(Boolean))];
 const imports = relevantIds.length ? (await query(`
   SELECT DISTINCT ON (i.media_id) i.media_id, i.file_id, i.revision, i.content_hash, s.account_id, m.filename
   FROM gallery_dropbox_imports i JOIN gallery_dropbox_sources s ON s.album_id=i.album_id
   JOIN gallery_media m ON m.id=i.media_id AND m.album_id=i.album_id
   WHERE i.media_id=ANY($1::uuid[]) AND m.status<>'ARCHIVED'
      AND ((m.source_provider='DROPBOX' AND m.external_capture_id=i.file_id
      AND m.source_metadata->>'revision'=i.revision AND m.source_metadata->>'content_hash'=i.content_hash)
      OR i.verified_media_checksum=m.checksum)
   ORDER BY i.media_id,(i.verified_media_checksum IS NOT NULL),i.imported_at DESC,i.file_id,i.revision`, [relevantIds])).rows : [];
 const byMedia = new Map(imports.map(row => [row.media_id, {id:row.file_id, revision:row.revision, hash:row.content_hash, accountId:row.account_id, filename:row.filename}]));
 return assets.map(asset => {
   const matches = rows.filter(row => row.id === asset.mediaId);
   const row = matches.length === 1 ? matches[0] : null;
   const own = row ? byMedia.get(row.id) : null;
   const counterpart = row && allowPairs ? byMedia.get(row.counterpart_id) : null;
   return {
     label: asset.label || 'Selected photo',
     branded: row?.branded === false ? counterpart || null : own || byMedia.get(row?.anchor_id) || null,
     unbranded: row?.branded === false ? own || null : counterpart || null,
     brandedIsStrip: !!(row?.kind === 'EXTRACTED_CROP' && !own && byMedia.has(row.anchor_id)),
   };
 });
}

export async function openKeepsakesDropboxSource(source, connect = connectedDropboxGallery) {
 if (!source) throw new AppError('No exact Dropbox source is linked.',404,'KEEPSAKES_DROPBOX_MATCH_NEEDED');
 if (process.env.APP_ENV === 'staging' && process.env.STAGING_EXTERNAL_INTEGRATIONS_ENABLED !== 'true') throw new AppError('Dropbox access is paused in staging.',409,'DROPBOX_SYNC_PAUSED');
 const client = await connect();
 if (client.accountId !== source.accountId) throw new AppError('The original Dropbox account is unavailable.',409,'DROPBOX_ACCOUNT_MISMATCH');
 return {url:await client.temporaryLink(source)};
}
