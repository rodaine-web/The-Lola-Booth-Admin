// Retail prices reviewed from the approved staging catalogue, 2026-11-28.
export const KEEPSAKES_LIVE_PRICES=Object.freeze({'edited-photo':999,'edited-strip':1299,'edited-package':1999,keychain:1299,magnet:999,'jacketed-print':1499,'framed-photo':1999,'acrylic-display':2999});
// Exact identifiers/names verified against Stripe's Tax Codes API. The owner
// selects the category; expiring download links do not expire downloaded JPEGs.
export const KEEPSAKES_DIGITAL_TAX_CHOICES=Object.freeze({
 txcd_20051002:'Digital Image Modification Service (Excl. Restoration) - For Digital Images',
 txcd_10501000:'Digital Photographs/Images - downloaded - non subscription - with permanent rights'
});
export const KEEPSAKES_DEFERRED_PRODUCTS=Object.freeze(['postcard','premium-acrylic','photo-book','metal-print']);

// Owner confirmed paid photo-editing service on 2026-11-28.
export const KEEPSAKES_APPROVED_DIGITAL_TAX_CODE='txcd_20051002';
