import {keepsakesMode} from '../../../shared/keepsakes-environment.js';
import {AppError} from '../utils/errors.js';
import {pool,query} from '../db/pool.js';
async function assertOrderMode(id){const row=(await query('SELECT mode FROM keepsakes_orders WHERE id=$1',[id])).rows[0];if(row&&row.mode!==keepsakesMode())throw new AppError('This order belongs to another payment environment.',409,'KEEPSAKES_MODE_MISMATCH');}
// Session lock protects committed supplier reservations across network calls;
// transaction locks in payment/refund handlers conflict with the same key.
export async function withKeepsakesOrderLock(id,work){
 const client=await pool.connect();
 try{await client.query("SELECT pg_advisory_lock(hashtextextended($1,0))",[`keepsakes:${id}`]);await assertOrderMode(id);return await work();}
 finally{try{await client.query("SELECT pg_advisory_unlock(hashtextextended($1,0))",[`keepsakes:${id}`]);}finally{client.release();}}
}
export async function lockKeepsakesOrder(id){await query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[`keepsakes:${id}`]);await assertOrderMode(id);}
