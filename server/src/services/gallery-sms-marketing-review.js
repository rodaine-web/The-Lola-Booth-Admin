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

async function inspectMarketingAudience(albumId, digest) {
    const shares = (await query(
      `SELECT s.filename,s.person_id,s.recipient_ciphertext
       FROM fiesta_gallery_shares s WHERE s.album_id=$1 AND s.channel='SMS'`, [albumId],
    )).rows.map(row => ({...row, mobile:usMobile(decryptSecretJson(row.recipient_ciphertext).recipient)}));
    if (!shares.length || shares.some(row => !row.mobile) || marketingShareDigest(shares) !== digest) {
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
    const recipients = [];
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
      let privateToken;
      if (peopleCounts.get(personId)===1 && grantUsable(key) && files && [...group.files].every(filename => files.has(filename))) {
        try {
          const {token} = openCredentials(key.encrypted_credentials,gallerySecret(),process.env.APP_ENV || process.env.NODE_ENV);
          verified = /^[-_A-Za-z0-9]{43}$/.test(token) && hashCredential(token) === key.token_hash;
          if (verified) privateToken = token;
        } catch {
          // A credential that cannot be opened is excluded from the review.
        }
      }
      if (verified) counts.privateLinksVerified++;
      else counts.linksUnverified++;
      if (verified && !optedOut) {
        counts.eligible++;
        recipients.push({contactHash, mobile, personId, privateToken, tokenHash: key.token_hash});
      }
    }
    return {counts, hashes, recipients};
}

export async function reviewGalleryMarketingConsent(albumId, input, user) {
  return transaction(async () => {
    const {counts, hashes} = await inspectMarketingAudience(albumId, input.digest);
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
    const path = 'https://gallery.thelolabooth.com/p/';
    return {...counts, queued:0,
      sample:input.template.replace('{{secure_photo_link}}',path+'[private link token]'),
      segments:smsSegments(input.template.replace('{{secure_photo_link}}',path+'A'.repeat(43))).segments};

  });
}

const shortLink = token => 'https://gallery.thelolabooth.com/p/' + token;
const campaignBlocked = message => new AppError(message,409,'MARKETING_SMS_BLOCKED');

export async function heldMarketingCampaign(albumId) {
  return (await query(
    `SELECT id, state, jsonb_array_length(audience) AS recipients, released_count AS "releasedCount",
      created_at AS "heldAt", released_at AS "releasedAt"
      FROM gallery_sms_marketing_campaigns WHERE album_id=$1`,[albumId]
  )).rows[0] || null;
}

async function recordedAudience(albumId, digest) {
  const consents = (await query(
    'SELECT contact_hash, source_digest FROM gallery_sms_marketing_consents WHERE album_id=$1',[albumId]
  )).rows;
  const digests = new Set(consents.map(row => row.source_digest));
  if (digests.size !== 1 || (digest && !digests.has(digest))) {
    throw campaignBlocked('Record and verify one consistent marketing consent import for this gallery first.');
  }
  const sourceDigest = digests.values().next().value;
  const report = await inspectMarketingAudience(albumId,sourceDigest);
  const authorized = new Set(consents.map(row => row.contact_hash));
  return {sourceDigest,recipients:report.recipients.filter(row => authorized.has(row.contactHash))};
}

export async function holdMarketingCampaign(albumId, template, user) {
  return transaction(async () => {
    const album = (await query(
      `SELECT id FROM gallery_albums WHERE id=$1 AND status IN ('PUBLISHED','DELIVERED')
        AND (expires_at IS NULL OR expires_at>now()) FOR UPDATE`, [albumId]
    )).rows[0];
    if (!album) throw campaignBlocked('Use an active published gallery.');
    const existing = await heldMarketingCampaign(albumId);
    if (existing) {
      const stored = (await query('SELECT template FROM gallery_sms_marketing_campaigns WHERE id=$1',[existing.id])).rows[0];
      if (existing.state === 'HELD' && stored.template === template) return existing;
      throw campaignBlocked('This gallery already has a marketing SMS campaign.');
    }
    const {sourceDigest,recipients:eligible} = await recordedAudience(albumId);
    const alreadyQueued = new Set((await query(
      `SELECT d.contact_hash FROM gallery_notification_deliveries d
        JOIN gallery_albums a ON a.event_id=d.event_id WHERE a.id=$1 AND d.channel='SMS'`,[albumId]
    )).rows.map(row => row.contact_hash));
    const recipients = eligible.filter(row => !alreadyQueued.has(row.contactHash));
    if (!recipients.length) throw campaignBlocked('There are no eligible guests with recorded consent, a verified photo link, and no STOP exclusion.');
    if (recipients.some(row => smsSegments(template.replace('{{secure_photo_link}}',shortLink(row.privateToken))).segments !== 1)) {
      throw campaignBlocked('Every personalized message must fit in one SMS segment.');
    }
    const audience = recipients.map(({contactHash,personId,tokenHash}) => ({contactHash,personId,tokenHash}));
    const campaign = (await query(
      `INSERT INTO gallery_sms_marketing_campaigns(album_id,template,source_digest,audience,created_by)
        VALUES($1,$2,$3,$4,$5) RETURNING id`,[albumId,template,sourceDigest,JSON.stringify(audience),user.id]
    )).rows[0];
    await writeAudit({req:{user},action:'gallery_sms_marketing_held',entity:'gallery_notification',entityId:campaign.id,
      after:{albumId,recipients:audience.length}});
    return heldMarketingCampaign(albumId);
  });
}

export async function marketingReleaseRecipients(campaign) {
  const {recipients} = await recordedAudience(campaign.album_id,campaign.source_digest);
  const held = new Map(campaign.audience.map(row => [row.contactHash,row]));
  return recipients.filter(row => {
    const approved = held.get(row.contactHash);
    return approved?.personId === row.personId && approved.tokenHash === row.tokenHash;
  }).map(row => ({...row, link:shortLink(row.privateToken)}));
}

export async function marketingDeliveryAuthorized(delivery) {
  const scope = delivery.scopes?.[0];
  if (delivery.channel !== 'SMS' || delivery.scopes?.length !== 1 || !scope) return false;
  const key = (await query(
    `SELECT k.*,a.status AS album_status,a.expires_at AS album_expires_at,p.status AS person_status
      FROM gallery_sms_marketing_campaigns c
      JOIN gallery_sms_marketing_consents consent ON consent.album_id=c.album_id AND consent.source_digest=c.source_digest
      JOIN gallery_albums a ON a.id=c.album_id
      JOIN events e ON e.id=a.event_id AND e.deleted_at IS NULL
      JOIN gallery_people p ON p.id=$3 AND p.album_id=a.id
      JOIN gallery_access_keys k ON k.album_id=a.id AND k.person_id=p.id AND k.type='PERSON'
      WHERE c.id=$1 AND c.state='RELEASED' AND consent.contact_hash=$2 AND a.id=$4
      ORDER BY k.created_at DESC,k.id DESC LIMIT 1`,
    [delivery.marketing_campaign_id,delivery.contact_hash,scope.personId,scope.albumId]
  )).rows[0];
  if (!grantUsable(key)) return false;
  try {
    const {token} = openCredentials(key.encrypted_credentials,gallerySecret(),process.env.APP_ENV || process.env.NODE_ENV);
    const {body} = decryptSecretJson(delivery.body_ciphertext);
    return /^[-_A-Za-z0-9]{43}$/.test(token) && hashCredential(token) === key.token_hash && body.includes(shortLink(token));
  } catch {
    return false;
  }
}
