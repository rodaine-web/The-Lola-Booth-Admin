import {createHash} from 'node:crypto';
import {query, transaction} from '../db/pool.js';
import {env} from '../config/env.js';
import {AppError} from '../utils/errors.js';
import {decryptSecretJson} from './integration-secrets.js';
import {grantUsable, hashCredential, openCredentials} from './gallery-policy.js';
import {existingSmsOptOut, notificationContactHash} from './gallery-notification-service.js';
import {writeAudit} from './audit-service.js';
import {smsSegments, usMobile} from '../../../shared/gallery-notification-policy.js';

export function marketingShareDigest(shares) {
  const canonical = [...new Set(shares.map(({mobile, filename}) =>
    JSON.stringify([mobile, filename])))].sort().join('\n');
  return createHash('sha256').update(canonical).digest('hex');
}

const gallerySecret = () => process.env.GALLERY_SIGNING_SECRET || env.jwtSecret;

export async function reviewGalleryMarketingConsent(albumId, input, user) {
  return transaction(async () => {
    const shares = (await query(
      `SELECT s.filename,s.person_id,s.recipient_ciphertext
       FROM fiesta_gallery_shares s WHERE s.album_id=$1 AND s.channel='SMS'`, [albumId],
    )).rows.map(row => ({...row, mobile:usMobile(decryptSecretJson(row.recipient_ciphertext).recipient)}));
    if (!shares.length || shares.some(row => !row.mobile) || marketingShareDigest(shares) !== input.digest) {
      throw new AppError('The approved phone and filename pairs in the sheet differ from the gallery import. No consent was recorded.',409,'MARKETING_CONSENT_SOURCE_MISMATCH');
    }
    const groups = new Map();
    for (const share of shares) {
      if (!groups.has(share.mobile)) groups.set(share.mobile, {people:new Set(), files:new Set()});
      const group = groups.get(share.mobile);
      group.people.add(share.person_id);
      group.files.add(share.filename);
    }
    const keys = (await query(
      `SELECT DISTINCT ON(k.person_id) k.*,a.status AS album_status,a.expires_at AS album_expires_at,p.status AS person_status
       FROM gallery_access_keys k JOIN gallery_albums a ON a.id=k.album_id
       JOIN gallery_people p ON p.id=k.person_id AND p.album_id=k.album_id
       JOIN events e ON e.id=a.event_id AND e.deleted_at IS NULL
       WHERE k.album_id=$1 AND k.type='PERSON'
       ORDER BY k.person_id,k.created_at DESC,k.id DESC`, [albumId],
    )).rows;
    const keyByPerson = new Map(keys.map(key => [key.person_id,key]));
    const visible = (await query(
      `SELECT mp.person_id,m.filename FROM gallery_media_people mp
       JOIN gallery_media m ON m.id=mp.media_id AND m.album_id=mp.album_id
       WHERE mp.album_id=$1 AND m.status='VISIBLE' AND m.media_type='IMAGE'`, [albumId],
    )).rows;
    const filesByPerson = new Map();
    for (const row of visible) {
      if (!filesByPerson.has(row.person_id)) filesByPerson.set(row.person_id, new Set());
      filesByPerson.get(row.person_id).add(row.filename);
    }
    const hashes = [...groups.keys()].map(mobile => notificationContactHash('SMS',mobile));
    const suppressed = new Set((await query(
      'SELECT contact_hash FROM gallery_notification_suppressions WHERE channel=\'SMS\' AND contact_hash=ANY($1::text[])',
      [hashes],
    )).rows.map(row => row.contact_hash));
    const counts = {sheetContacts:groups.size, recorded:0, stopExcluded:0, privateLinksVerified:0, linksUnverified:0, eligible:0};
    const peopleCounts = new Map();
    for (const group of groups.values()) {
      for (const id of group.people) peopleCounts.set(id,(peopleCounts.get(id)||0)+1);
    }
    for (const [mobile,group] of groups) {
      const contactHash = notificationContactHash('SMS',mobile);
      const optedOut = suppressed.has(contactHash) || await existingSmsOptOut(mobile);
      if (optedOut) counts.stopExcluded++;
      const personId = group.people.size === 1 ? group.people.values().next().value : null;
      const key = keyByPerson.get(personId);
      const files = filesByPerson.get(personId);
      let verified = false;
      if (peopleCounts.get(personId)===1 && grantUsable(key) && files && [...group.files].every(filename => files.has(filename))) {
        try {
          const {token} = openCredentials(key.encrypted_credentials,gallerySecret(),process.env.APP_ENV || process.env.NODE_ENV);
          verified = /^[-_A-Za-z0-9]{43}$/.test(token) && hashCredential(token) === key.token_hash;
        } catch {
          // A credential that cannot be opened is excluded from the review.
        }
      }
      if (verified) counts.privateLinksVerified++;
      else counts.linksUnverified++;
      if (verified && !optedOut) counts.eligible++;
    }
    const saved = await query(
      `INSERT INTO gallery_sms_marketing_consents(album_id,contact_hash,source_name,source_digest,recorded_by)
       SELECT $1,contact_hash,$2,$3,$4 FROM unnest($5::text[]) AS consent(contact_hash)
       ON CONFLICT(album_id,contact_hash) DO UPDATE SET source_name=EXCLUDED.source_name,
       source_digest=EXCLUDED.source_digest,recorded_by=EXCLUDED.recorded_by,recorded_at=now()`,
      [albumId,input.sourceName,input.digest,user.id,hashes],
    );
    counts.recorded=saved.rowCount;
    await writeAudit({req:{user},action:'gallery_sms_marketing_consent_reviewed',entity:'gallery_notification',entityId:albumId,
      after:{...counts,sourceName:input.sourceName,sourceDigest:input.digest}});
    const path = 'https://gallery.thelolabooth.com/gallery/p/';
    return {...counts, queued:0,
      sample:input.template.replace('{{secure_photo_link}}',path+'[private link token]'),
      segments:smsSegments(input.template.replace('{{secure_photo_link}}',path+'A'.repeat(43))).segments};

  });
}
