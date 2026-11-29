import {z} from 'zod';
import {query,transaction} from '../db/pool.js';
import {lockKeepsakesOrder} from './keepsakes-order-lock.js';
import {assertKeepsakes,keepsakesSnapshot} from './keepsakes-service.js';
import {assertKeepsakesManager} from './keepsakes-admin-service.js';
import {decryptSecretJson} from './integration-secrets.js';
import {remainingItemUnits} from '../../../shared/keepsakes-refunds.js';
import {orderHasGlobalHold} from '../../../shared/keepsakes-order-workflow.js';
import {syncKeepsakesOrder} from './keepsakes-lifecycle-service.js';
import {writeAudit} from './audit-service.js';
import {AppError} from '../utils/errors.js';
const fail=message=>new AppError(message,409,'KEEPSAKES_MANUAL_SHIPPING_REVIEW');
const trackingSchema=z.object({carrier:z.string().trim().min(1).max(100),trackingNumber:z.string().trim().min(1).max(150),trackingUrl:z.url().max(2000).refine(v=>{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password;})}).strict();
export async function manualShipOrder(orderId,raw,user){
 assertKeepsakes();assertKeepsakesManager(user);
 const input=z.object({confirmed:z.literal(true),tracking:trackingSchema}).strict().parse(raw);
 return transaction(async()=>{
  await lockKeepsakesOrder(orderId);
  const order=(await query('SELECT * FROM keepsakes_orders WHERE id=$1 FOR UPDATE',[orderId])).rows[0];
  const jobs=(await query('SELECT * FROM keepsakes_fulfillments WHERE order_id=$1 FOR UPDATE',[orderId])).rows;
  if(orderHasGlobalHold(order,jobs))throw fail('Resolve the payment or order hold before shipping.');
  const previous=(await query('SELECT * FROM keepsakes_manual_shipments WHERE order_id=$1',[orderId])).rows[0];
  if(previous){
   if(['carrier','trackingNumber','trackingUrl'].some(k=>previous.tracking[k]!==input.tracking[k]))throw fail('This order already has a manual shipment. Review its tracking before making changes.');
   return {saved:true,alreadyShipped:true};
  }
  const physical=jobs.filter(j=>j.provider==='IN_HOUSE'&&j.status!=='CANCELLED'&&remainingItemUnits(order.snapshot.items[j.item_index])>0);
  if(!physical.length||physical.some(j=>j.status!=='FULFILLED'))throw fail('Fulfill and pack all in-house items before recording this shipment.');
  const items=keepsakesSnapshot(order.snapshot).items,contact=decryptSecretJson(order.contact_ciphertext);
  const addresses=physical.map(j=>items[j.item_index].shippingAddress||contact.shippingAddress);
  const normalized=a=>a&&JSON.stringify(['name','address1','address2','city','state','zip','country'].map(k=>String(a[k]||'').trim().toLowerCase().replace(/\s+/g,' ')));
  if(addresses.some(a=>!a)||new Set(addresses.map(normalized)).size!==1)throw fail('This order has different delivery destinations. Review the addresses before combining its items into one shipment.');
  const labels=(await query('SELECT status FROM keepsakes_shippo_labels WHERE order_id=$1 AND archived_at IS NULL FOR UPDATE',[orderId])).rows;
  if(labels.some(l=>!['QUOTED','VOIDED','ERROR'].includes(l.status)))throw fail('Review and void or reconcile the existing Shippo label before shipping manually.');
  const tracking={...input.tracking,source:'MANUAL',status:'TRANSIT'},indices=physical.map(j=>j.item_index);
  await query('INSERT INTO keepsakes_manual_shipments(order_id,tracking,item_indices,created_by) VALUES($1,$2,$3,$4)',[orderId,JSON.stringify(tracking),indices,user.id]);
  await query("UPDATE keepsakes_fulfillments SET status='SHIPPED',tracking=$2,updated_at=now() WHERE order_id=$1 AND provider='IN_HOUSE' AND item_index=ANY($3::int[])",[orderId,JSON.stringify([tracking]),indices]);
  await query('UPDATE keepsakes_shippo_labels SET archived_at=now() WHERE order_id=$1 AND archived_at IS NULL',[orderId]);
  await writeAudit({req:{user},action:'keepsakes_manual_shipment',entity:'keepsakes',entityId:orderId,after:{tracking,itemIndices:indices}});
  await query('INSERT INTO keepsakes_events(order_id,action,details) VALUES($1,$2,$3)',[orderId,'manual_shipment',{message:'Admin confirmed carrier handoff for all in-house items. One shipment; no API label purchased.'}]);
  await syncKeepsakesOrder(orderId);return {saved:true};
 });
}
export async function confirmManualDelivery(orderId,raw,user){
 assertKeepsakes();assertKeepsakesManager(user);z.object({confirmed:z.literal(true)}).strict().parse(raw);
 return transaction(async()=>{
  await lockKeepsakesOrder(orderId);
  const order=(await query('SELECT * FROM keepsakes_orders WHERE id=$1 FOR UPDATE',[orderId])).rows[0],jobs=(await query('SELECT * FROM keepsakes_fulfillments WHERE order_id=$1 FOR UPDATE',[orderId])).rows;
  if(orderHasGlobalHold(order,jobs))throw fail('Resolve the order hold before confirming delivery.');
  const shipment=(await query('SELECT * FROM keepsakes_manual_shipments WHERE order_id=$1 FOR UPDATE',[orderId])).rows[0];
  if(!shipment)throw fail('Record the manual shipment first.');if(shipment.delivered_at)return {saved:true,alreadyDelivered:true};
  const tracking={...shipment.tracking,status:'DELIVERED'};
  await query('UPDATE keepsakes_manual_shipments SET delivered_at=now(),delivered_by=$2,tracking=$3 WHERE order_id=$1',[orderId,user.id,JSON.stringify(tracking)]);
  await query("UPDATE keepsakes_fulfillments SET status='COMPLETE',tracking=$2,updated_at=now() WHERE order_id=$1 AND provider='IN_HOUSE' AND status='SHIPPED' AND item_index=ANY($3::int[])",[orderId,JSON.stringify([tracking]),shipment.item_indices]);
  await writeAudit({req:{user},action:'keepsakes_manual_delivery_confirmed',entity:'keepsakes',entityId:orderId,after:{source:'ADMIN_CONFIRMATION'}});
  await query('INSERT INTO keepsakes_events(order_id,action,details) VALUES($1,$2,$3)',[orderId,'manual_delivery_confirmed',{message:'Admin checked the carrier tracking and confirmed delivery.'}]);
  await syncKeepsakesOrder(orderId);return {saved:true};
 });
}
