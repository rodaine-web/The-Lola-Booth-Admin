import { reportingQuery } from './reporting-query.js';
import { keepsakesMode } from '../../../shared/keepsakes-environment.js';

export const revenueDefinitions = {
  booked_deposits: 'Net payments received in the period for active bookings still awaiting completion, including Keepsakes Station service fees.',
  earned_booking_revenue: 'Issued invoice value (or legacy booking value when no issued invoices exist) recognized on event completion, including Keepsakes Station service fees. Older completed events use their scheduled event date when a completion timestamp is unavailable.',
  product_revenue: 'Delivered Keepsakes merchandise value after discounts and confirmed refunds. Excludes tax, shipping and orders on financial hold. Staging uses test orders.'
};

const revenueEntries = `
  WITH issued_invoices AS (
    SELECT event_id, sum(total) AS total
    FROM invoices
    WHERE event_id IS NOT NULL AND status NOT IN ('DRAFT','VOID','REFUNDED')
    GROUP BY event_id
  ), entries AS (
    SELECT 'booked_deposits' AS category, p.id, e.event_name AS label,
           GREATEST(0,p.amount-p.refunded_amount-p.disputed_amount) AS amount,
           COALESCE(p.paid_at,p.payment_date::timestamp AT TIME ZONE $3,p.created_at) AS occurred_at,
           '/events/events/' || e.id AS href
    FROM payments p
    JOIN events e ON e.id=p.event_id
    WHERE e.status IN ('PENDING_DEPOSIT','CONFIRMED','PREPARING','READY','IN_PROGRESS')
      AND e.operational_status <> 'COMPLETED'
      AND (EXISTS (SELECT 1 FROM bookings b WHERE b.event_id=e.id)
           OR EXISTS (SELECT 1 FROM issued_invoices i WHERE i.event_id=e.id))
      AND p.status IN ('SUCCEEDED','PARTIALLY_REFUNDED','REFUNDED')
      AND NOT EXISTS (SELECT 1 FROM keepsakes_orders o WHERE p.provider='STRIPE'
                      AND o.stripe_payment_intent=p.provider_payment_id)
    UNION ALL
    SELECT 'earned_booking_revenue', e.id, e.event_name, COALESCE(i.total,b.total),
           COALESCE(e.event_completed_at,e.event_date::timestamp AT TIME ZONE $3),
           '/events/events/' || e.id
    FROM events e
    LEFT JOIN issued_invoices i ON i.event_id=e.id
    LEFT JOIN LATERAL (
      SELECT sum(b.total) AS total FROM bookings b WHERE b.event_id=e.id
    ) b ON i.event_id IS NULL
    WHERE e.status='COMPLETED' OR (e.operational_status='COMPLETED' AND e.status<>'CANCELLED')
    UNION ALL
    SELECT 'product_revenue', o.id, 'Keepsakes order ' || upper(left(o.id::text,8)),
           LEAST(GREATEST(0,o.subtotal_cents-COALESCE((o.snapshot->'discount'->>'cents')::int,0)),
                 GREATEST(0,o.total_cents-o.refunded_cents-o.shipping_cents-o.tax_cents)) / 100.0,
           GREATEST(o.delivered_at, completion.completed_at), '/sales/keepsakes?tab=orders&order=' || o.id
    FROM keepsakes_orders o
    LEFT JOIN LATERAL (
      SELECT max(f.updated_at) AS completed_at
      FROM keepsakes_fulfillments f
      WHERE f.order_id=o.id AND f.status='COMPLETE'
    ) completion ON true
    WHERE o.mode=$4 AND o.status='COMPLETE' AND o.paid_at IS NOT NULL
  ), period_entries AS (
    SELECT *,to_char(occurred_at AT TIME ZONE $3,$5) AS bucket
    FROM entries WHERE occurred_at >= $1 AND occurred_at < $2 AND amount > 0
  )
`;

export async function salesRevenue([start,end], timezone, format, selection) {
  const params = [start,end,timezone,keepsakesMode(),format];
  if (selection) {
    const { rows } = await reportingQuery(`${revenueEntries}
      SELECT category,id,label,amount,occurred_at,href FROM period_entries
      WHERE category=$6 AND ($7::text IS NULL OR bucket=$7)
      ORDER BY occurred_at DESC,id LIMIT 101`, [...params,selection.category,selection.bucket ?? null]);
    return { records:rows.slice(0,100), truncated:rows.length>100 };
  }

  const { rows } = await reportingQuery(`${revenueEntries}
    SELECT bucket, category, sum(amount) AS amount
    FROM period_entries GROUP BY bucket,category ORDER BY bucket`, params);
  const totals = Object.fromEntries(Object.keys(revenueDefinitions).map(key => [key,0]));
  const buckets = new Map();
  for (const { bucket, category, amount } of rows) {
    if (!buckets.has(bucket)) buckets.set(bucket,{...Object.fromEntries(Object.keys(totals).map(key=>[key,0])),bucket});
    buckets.get(bucket)[category] = Number(amount);
    totals[category] += Number(amount);
  }
  return { totals, trends:[...buckets.values()], productMode:keepsakesMode() };
}

export function salesBucketFormat(range) {
  return range === 'ytd' ? 'YYYY-MM' : range === 'today' ? 'YYYY-MM-DD HH24:00' : 'YYYY-MM-DD';
}
