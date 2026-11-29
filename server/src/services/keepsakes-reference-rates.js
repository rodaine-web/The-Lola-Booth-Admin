import {z} from 'zod';
import {AppError} from '../utils/errors.js';
export const referenceRate=z.object({id:z.string().regex(/^[\w-]+$/).max(60),carrier:z.string().trim().min(1).max(100),service:z.string().trim().min(1).max(100),maxWeightOz:z.number().positive().max(2400),amountCents:z.number().int().positive().max(100000),states:z.array(z.string().regex(/^[A-Z]{2}$/)).max(60).default([])}).strict();
export function referenceShippingRate(payload,config){
 const address=payload.address_to,weight=Number(payload.parcels?.[0]?.weight);
 if(address?.country!=='US'||!Number.isFinite(weight)||weight<=0)throw new AppError('No saved shipping rate covers this delivery. Contact us for shipping assistance.',409,'SHIPPO_REFERENCE_RATE_REQUIRED');
 const candidates=(config.referenceRates||[]).filter(r=>r.maxWeightOz>=weight&&(!r.states.length||r.states.includes(address.state)));
 candidates.sort((a,b)=>(a.states.length?0:1)-(b.states.length?0:1)||a.maxWeightOz-b.maxWeightOz||a.amountCents-b.amountCents||a.id.localeCompare(b.id));
 const rate=candidates[0];
 if(!rate)throw new AppError('No saved shipping rate covers this delivery. Contact us for shipping assistance.',409,'SHIPPO_REFERENCE_RATE_REQUIRED');
 return {id:rate.id,cents:rate.amountCents,carrier:rate.carrier,service:rate.service,source:'ADMIN_REFERENCE',sourceNote:config.referenceNote,estimatedDays:null};
}
