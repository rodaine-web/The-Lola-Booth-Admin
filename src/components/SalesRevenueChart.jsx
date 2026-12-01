import './sales-revenue.css';
import { useEffect, useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../api/client.js';
import { formatMoney } from '../utils/display.js';
import AsyncState from './AsyncState.jsx';

export const salesCategories = [
  { key:'booked_deposits', label:'Booked Revenue', color:'#a7794d' },
  { key:'earned_booking_revenue', label:'Earned Booking Revenue', color:'#252c35' },
  { key:'product_revenue', label:'Product Revenue', color:'#567f71' }
];

function bucketLabel(value) {
  const [date,time] = value.split(' ');
  if (time) return time;
  const [,month,day] = date.split('-');
  const label = new Intl.DateTimeFormat('en-US',{month:'short',timeZone:'UTC'})
    .format(new Date(`${date.length===7?date+'-01':date}T12:00:00Z`));
  return day ? `${label} ${Number(day)}` : label;
}

export default function SalesRevenueChart({ sales, period, canDrill }) {
  const detailId = useId();
  const [selection,setSelection] = useState(null);
  const choose = (category,bucket='') => setSelection({
    category,bucket,from:period.start,to:period.end
  });
  const current = selection?.from===period?.start && selection?.to===period?.end ? selection : null;
  if (!sales) return <p>Sales reporting is unavailable for this period.</p>;
  return (
    <div className="sales-revenue">
      <div className="sales-revenue-totals">
        {salesCategories.map(({key,label,color})=>{
          const contents = <><span><i style={{background:color}}/>{label}</span><strong>{formatMoney(sales.totals[key])}</strong></>;
          return canDrill
            ? <button key={key} type="button" aria-controls={current ? detailId : undefined}
                aria-pressed={current?.category===key} onClick={()=>choose(key)}>{contents}</button>
            : <div key={key}>{contents}</div>;
        })}
      </div>
      {sales.productMode==='TEST' && <p className="note-text">Product Revenue includes staging test orders.</p>}
      {sales.trends.length ? (
        <ResponsiveContainer width="100%" height={205}>
          <BarChart data={sales.trends} margin={{top:8,right:4,left:5,bottom:0}}>
            <CartesianGrid stroke="#eef0f4" vertical={false}/>
            <XAxis dataKey="bucket" tickFormatter={bucketLabel} tick={{fontSize:11}} axisLine={false} tickLine={false}/>
            <YAxis tickFormatter={value=>value>=1000 ? `$${value/1000}k` : formatMoney(value)}
              width={50} tick={{fontSize:10}} axisLine={false} tickLine={false}/>
            <Tooltip formatter={value=>formatMoney(value)} labelFormatter={bucketLabel}/>
            {salesCategories.map(({key,label,color})=>
              <Bar key={key} dataKey={key} name={label} fill={color} isAnimationActive={false}
                maxBarSize={24} radius={[2,2,0,0]} cursor={canDrill ? 'pointer' : undefined}
                onClick={canDrill ? entry=>choose(key,entry.payload.bucket) : undefined}/>
            )}
          </BarChart>
        </ResponsiveContainer>
      ) : <p className="note-text">No sales recorded for this period.</p>}
      {current && canDrill && <RevenueRecords id={detailId} selection={current} buckets={sales.trends}
        onBucket={bucket=>choose(current.category,bucket)} onClose={()=>setSelection(null)}/>}
    </div>
  );
}

function RevenueRecords({id,selection,buckets,onBucket,onClose}) {
  const [result,setResult] = useState(null);
  const [retry,setRetry] = useState(0);
  const {category,bucket,from,to} = selection;
  const params = new URLSearchParams({ category,from,to });
  if (bucket) params.set('bucket',bucket);
  const request = params.toString();

  useEffect(()=>{
    let active = true;
    api.get(`/dashboard/sales-records?${request}`)
      .then(data=>{ if(active)setResult({request,retry,data}); })
      .catch(error=>{ if(active)setResult({request,retry,error:error.message}); });
    return ()=>{ active=false; };
  },[request,retry]);

  const current = result?.request===request && result.retry===retry ? result : null;
  return (
    <section id={id} className="sales-revenue-records" aria-label="Revenue records">
      <div className="dashboard-card-heading">
        <h3>{salesCategories.find(item=>item.key===category).label} records</h3>
        <button type="button" onClick={onClose}>Close</button>
      </div>
      <label>Period detail <select value={bucket} onChange={event=>onBucket(event.target.value)}>
        <option value="">All selected dates</option>
        {buckets.map(row=><option key={row.bucket} value={row.bucket}>{bucketLabel(row.bucket)}</option>)}
      </select></label>
      <AsyncState loading={!current} error={current?.error} noun="revenue records" onRetry={()=>setRetry(value=>value+1)}/>
      {current?.data && <>
        {current.data.records.length ? <ul>{current.data.records.map(row=>
          <li key={row.id}><Link to={row.href}>{row.label}</Link><strong>{formatMoney(row.amount)}</strong></li>
        )}</ul> : <p>No matching records.</p>}
        {current.data.truncated && <p>Showing the first 100 records. Choose a chart period to narrow the results.</p>}
      </>}
    </section>
  );
}
