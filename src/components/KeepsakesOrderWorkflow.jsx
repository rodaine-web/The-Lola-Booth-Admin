import KeepsakesManualShipment from './KeepsakesManualShipment.jsx';
import KeepsakesPostcardReview from './KeepsakesPostcardReview.jsx';
import KeepsakesOrderPackage from './KeepsakesOrderPackage.jsx';
import KeepsakesOrderAdjustments from './KeepsakesOrderAdjustments.jsx';
import {remainingItemUnits} from '../../shared/keepsakes-refunds.js';
import {useEffect,useRef,useState} from 'react';
import {ArrowLeft,ArrowRight,Check,CheckCircle2,Download,Package,Truck,RefreshCw,Mail,ShieldCheck} from 'lucide-react';
import {api} from '../api/client.js';
import {EditingOperations} from './KeepsakesRetailOperations.jsx';
import {keepsakesOrderStage,orderLane,orderHasGlobalHold} from '../../shared/keepsakes-order-workflow.js';

const base='/keepsakes-admin',money=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format((n||0)/100);
const human=s=>String(s||'Pending').toLowerCase().replaceAll('_',' ');
const steps=['Confirm order','Fulfill items','Ship order','Delivery'];
function DropboxCaptureLink({orderId,itemIndex,captureIndex,role,filename,label}){
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 if(!filename)return <span>{label} · Match needed</span>;
 return <><a href="#dropbox-capture" title={filename} aria-disabled={busy} onClick={async event=>{
  event.preventDefault();
  if(busy)return;
  const tab=window.open('about:blank','_blank');
  if(tab)tab.opener=null;
  setBusy(true);setError('');
  try {
   const {url}=await api.post(`${base}/orders/${orderId}/dropbox-source`,{itemIndex,captureIndex,role});
   if(tab)tab.location.replace(url);else window.location.assign(url);
  }catch {tab?.close();setError('Dropbox source unavailable. Check the connection or file revision.');}
  finally {setBusy(false);}
 }}>{busy?'Opening Dropbox…':label}</a>{error&&<small role="alert">{error}</small>}</>;
}
function DropboxCaptureSources({orderId,itemIndex,captures}){
 if(!captures?.length)return null;
 return <ul aria-label="Selected capture sources">{captures.map((capture,captureIndex)=><li key={captureIndex}>
  <small>{capture.label}</small>
  <DropboxCaptureLink orderId={orderId} itemIndex={itemIndex} captureIndex={captureIndex} role="branded" filename={capture.branded} label={capture.brandedIsStrip?'Branded strip in Dropbox':'This Branded Image'}/>
  {' · '}
  <DropboxCaptureLink orderId={orderId} itemIndex={itemIndex} captureIndex={captureIndex} role="unbranded" filename={capture.unbranded} label="This Unbranded Image"/>
 </li>)}</ul>;
}
function Address({value}){return value?<address>{value.name}<br/>{value.address1} {value.address2}<br/>{value.city}, {value.state} {value.zip}<br/>{value.country}</address>:<p>Delivery details are recorded per item.</p>;}
function Artwork({job}){
 const [url,setUrl]=useState(''),[error,setError]=useState('');
 useEffect(()=>{let active=true,objectUrl;if(job.artwork?.length)api.blob(`${base}/fulfillments/${job.id}/artwork/0`).then(blob=>{objectUrl=URL.createObjectURL(blob);if(active)setUrl(objectUrl);else URL.revokeObjectURL(objectUrl);}).catch(()=>{if(active)setError('Preview unavailable. Download the print file to review it.');});return()=>{active=false;if(objectUrl)URL.revokeObjectURL(objectUrl);};},[job.id,job.artwork?.length]);
 return <div className="kw-artwork">{url?<img src={url} alt={`${job.item.product.title} print artwork`}/>:<span>{error||'Preparing print preview…'}</span>}</div>;
}
function EventArtworkReview({id,data,writable,busy,act}){
 const [confirmed,setConfirmed]=useState(false);
 const [files,setFiles]=useState({});
 const path=`${base}/orders/${id}/event-fulfillment`;
 const items=data.order.snapshot.items;
 const fronts=data.eventFronts||[];
 const printItems=items.map((item,index)=>({item,index})).filter(({item})=>item.eventDesign);
 const revisionFor=index=>fronts.find(front=>front.item_index===index)?.revision;
 const revisions=printItems.map(({index})=>revisionFor(index));
 function upload(index){
  const file=files[index];
  setConfirmed(false);
  act(async()=>{
   if(file.size>9_000_000)throw new Error('Choose a print file under 9 MB.');
   const image=await new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(String(reader.result).split(',')[1]);
    reader.onerror=()=>reject(new Error('The print file could not be read.'));
    reader.readAsDataURL(file);
   });
   await api.post(`${path}/front/${index}`,{image});
   setFiles(current=>({...current,[index]:null}));
  },'Print front saved.');
 }
 return <section className="kw-step-panel">
  <h2>Prepare event keepsake artwork</h2>
  <p>Download the ordered captures and upload the finished front for each print. Any digital edits in this order enter the editing queue when you release it. Postcards enter the Lob {data.order.mode==='TEST'?'test ':''}proof queue for separate approval.</p>
  {printItems.map(({item,index})=><article key={index} className="kw-package">
   <h3>{item.product.title} · {item.eventDesign.orientation} · {item.assets.length} photo(s)</h3>
   <p>{item.eventDesign.label||item.eventDesign.id}</p>
   <ol>{item.assets.map((capture,position)=><li key={capture.id}>
    <button type="button" disabled={!writable||busy} onClick={()=>act(()=>api.download(`${path}/capture/${index}/${position}`,`capture-${position+1}.jpg`),'Capture downloaded.')}>
     Download capture {position+1}{capture.label?` · ${capture.label}`:''}
    </button>
   </li>)}</ol>
   <label>Print-ready front<input key={revisionFor(index)||'empty'} type="file" accept="image/png,image/jpeg" disabled={!writable||busy}
    onChange={event=>setFiles(current=>({...current,[index]:event.target.files[0]}))}/></label>
   <button type="button" disabled={!writable||busy||!files[index]} onClick={()=>upload(index)}>Save print front</button>
   {revisionFor(index)&&<button type="button" disabled={!writable||busy} onClick={()=>act(()=>api.download(`${path}/front/${index}`,`print-front-${index+1}.png`),'Print front downloaded.')}>Download saved front for review</button>}
  </article>)}
  <label className="kw-confirm"><input type="checkbox" checked={confirmed} disabled={!writable||busy||revisions.some(revision=>!revision)}
   onChange={event=>setConfirmed(event.target.checked)}/>I reviewed every print front against the selected design and ordered captures.</label>
  <button type="button" className="ka-primary" disabled={!writable||busy||!confirmed||revisions.some(revision=>!revision)}
   onClick={()=>act(()=>api.post(`${path}/release`,{confirmed:true,revisions}),data.order.mode==='TEST'?'Staging order released to fulfillment.':'Order released to fulfillment.')}>{data.order.mode==='TEST'?'Release to staging fulfillment':'Release to fulfillment'}</button>
 </section>;
}
export default function KeepsakesOrderWorkflow({id,canFulfill,canManage,initialLane='ALL',onBack,onChange}){
 const [data,setData]=useState(null),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[checked,setChecked]=useState(false),[labelApproval,setLabelApproval]=useState({}),[manual,setManual]=useState({});
 const [lane,setLane]=useState(['DIGITAL','IN_HOUSE','INTEGRATION'].includes(initialLane)?initialLane:'IN_HOUSE');
 const [shippingMethod,setShippingMethod]=useState('SHIPPO');
 useEffect(()=>{if(data?.order.snapshot.shipping?.provider==='ADMIN_REFERENCE')setShippingMethod('MANUAL');},[data?.order.id]);
 const heading=useRef(null);
 async function load(){const value=await api.get(`${base}/orders/${id}`);setData(value);return value;}
 useEffect(()=>{let active=true;api.get(`${base}/orders/${id}`).then(value=>{if(active)setData(value);}).catch(e=>{if(active)setError(e.message);});heading.current?.focus();return()=>{active=false;};},[id]);
 useEffect(()=>{if(busy)return;const timer=setInterval(()=>{if(document.visibilityState==='visible')load().catch(()=>{});},15000);return()=>clearInterval(timer);},[id,busy]);
 const jobs=(data?.fulfillments||[]).map(j=>{const item=data?.order.snapshot?.items?.[j.item_index]||j.item;return {...j,item:item?{...item,units:remainingItemUnits(item)}:item};}).filter(j=>j.status!=='CANCELLED'),inHouse=jobs.filter(j=>j.provider==='IN_HOUSE'),stage=keepsakesOrderStage(data?.order,inHouse),packages=data?.packages||[];
 useEffect(()=>{setChecked(false);},[stage.key,id,lane]);
 useEffect(()=>{if(data&&initialLane==='REVIEW'&&jobs.some(j=>j.status==='REQUIRES_REVIEW')){setLane(orderLane(jobs.find(j=>j.status==='REQUIRES_REVIEW').provider));return;}if(data&&!jobs.some(j=>orderLane(j.provider)===lane))setLane(jobs.some(j=>orderLane(j.provider)==='DIGITAL')?'DIGITAL':jobs.some(j=>orderLane(j.provider)==='IN_HOUSE')?'IN_HOUSE':'INTEGRATION');},[data?.order.id,jobs.length]);
 async function act(work,message){setBusy(true);setError('');setNotice('');try{await work();await load();setChecked(false);setLabelApproval({});setNotice(message);onChange();heading.current?.focus();}catch(e){setError(e.message);}finally{setBusy(false);}}
 const progress=action=>act(()=>api.post(`${base}/orders/${id}/progress`,{action,confirmed:true,...(action==='SHIP'&&!packages.length?{tracking:inHouse.filter(j=>j.status==='FULFILLED').map(j=>({jobId:j.id,...manual[j.id]}))}:{})}),{CONFIRM:'Order confirmed. Your print files are ready for fulfillment.',FULFILL:'Order fulfilled. Create the shipping label below.',SHIP:'Order marked shipped. The customer’s shipping email is queued.'}[action]);
 const artworkHold=data?.order.status==='REQUIRES_REVIEW'&&['Event design order held for artwork review.','Test payment confirmed. Event design order held for artwork review.'].includes(data?.order.last_error)&&data.order.snapshot.items.some(item=>item.eventDesign);
 const fullyRefunded=data?.order.status==='REFUNDED'&&Number(data.order.refunded_cents)>=Number(data.order.total_cents);
 const inventoryFollowUp=fullyRefunded&&inHouse.some(job=>job.status==='REQUIRES_REVIEW'&&job.item?.inventoryReserved);
 const providerFollowUp=fullyRefunded&&jobs.some(job=>orderLane(job.provider)==='INTEGRATION'&&job.provider_order_id&&job.status==='REQUIRES_REVIEW');
 const canProcess=canFulfill&&!orderHasGlobalHold(data?.order,jobs);
 const allLabelsReady=packages.length>0&&packages.every(p=>p.label?.status==='READY');
 const confirmedPackages=packages.filter(p=>p.label?.status==='READY');
 return <section className="kw-workspace" aria-label="Order fulfillment workspace">
  <button type="button" className="kw-back" onClick={onBack}><ArrowLeft size={17}/>Back to pending orders</button>
  <header className="kw-heading"><div><p className="ka-eyebrow">KEEPSAKES ORDER</p><h1 tabIndex={-1} ref={heading}>Order #{id.slice(0,8).toUpperCase()}</h1><p>{data?.order.album_title||'Your customer’s personalized keepsakes'}</p></div><div className="kw-heading-status"><span className="kw-paid"><ShieldCheck size={16}/>{fullyRefunded?'Refunded':data?.order.paid_at?'Payment received':'Payment unconfirmed'}</span><button onClick={()=>act(async()=>{},'Order refreshed.')} disabled={busy}><RefreshCw size={15}/>Refresh</button></div></header>
  {data&&!fullyRefunded&&<><nav className="ko-filters" aria-label="Order processing sections">{[['DIGITAL','Digital orders'],['IN_HOUSE','Fulfilled in-house'],['INTEGRATION','Fulfilled by integration']].filter(([key])=>jobs.some(j=>orderLane(j.provider)===key)).map(([key,title])=><button key={key} aria-pressed={lane===key} className={lane===key?'active':''} onClick={()=>setLane(key)}>{title} · {jobs.filter(j=>orderLane(j.provider)===key&&j.status==='REQUIRES_REVIEW').length?'Needs review':jobs.some(j=>orderLane(j.provider)===key&&j.status==='AWAITING_ARTWORK_APPROVAL')?'Awaiting approval':jobs.filter(j=>orderLane(j.provider)===key&&j.status!=='COMPLETE'&&j.status!=='CANCELLED').length?'In progress':'Complete'}</button>)}</nav>{jobs.some(j=>j.status==='REQUIRES_REVIEW')&&<p className="kw-callout">An item needs review. Open its processing section below. Other sections can continue independently.</p>}</>}
  {!fullyRefunded&&lane==='IN_HOUSE'&&<ol className="kw-steps" aria-label="Order fulfillment steps">{steps.map((title,index)=><li key={title} className={stage.index>index||stage.key==='COMPLETE'?'done':stage.index===index?'current':''} aria-current={stage.index===index?'step':undefined}><span>{stage.index>index||stage.key==='COMPLETE'?<Check size={17}/>:index+1}</span><strong>{title}</strong></li>)}</ol>}
  {error&&<p role="alert" className="kw-error">{error}</p>}{notice&&<p role="status" className="ka-notice">{notice}</p>}
  {artworkHold&&<EventArtworkReview key={id} id={id} data={data} writable={canFulfill} busy={busy} act={act}/>}
  {data&&!fullyRefunded&&!artworkHold&&jobs.length===0&&<p className="kw-callout">No active items remain. Review the cancellation and refund history below.</p>}{!data?<p role="status">Opening your order…</p>:artworkHold?null:<div className="kw-layout"><div className="kw-main">
   {fullyRefunded?<section className="kw-step-panel" aria-label="Refunded order">
    <h2>Order refunded</h2><p>The full payment was refunded. Fulfillment is closed.</p>
    {inventoryFollowUp&&<p>Review any keychain or other in-house stock already used for this order before returning it to available inventory.</p>}
    {providerFollowUp&&<p>Check the supplier’s cancellation or return status for any order already submitted.</p>}
   </section>:<section className="kw-step-panel" aria-label="Current fulfillment step">{lane==='IN_HOUSE'&&<><p className="ka-eyebrow">{stage.index<3?`STEP ${stage.index+1} OF 3`:'ORDER PROGRESS'}</p><h2>{stage.title}</h2><p className="kw-intro">{stage.description}</p>
   {inHouse.length>0&&<div className="kw-items">{inHouse.map(job=><article className="kw-item" key={job.id}><Artwork job={job}/><div><h3>{job.item?.product.title||'Keepsake'}</h3><p>{job.item?.variant.label} {job.item?.variant.dimensions&&`· ${job.item.variant.dimensions}`}</p><p><strong>Quantity {job.item?.units}</strong></p>{job.artwork?.length>0&&<button className="kw-download" onClick={()=>api.download(`${base}/production/${job.id}/artwork`,'Lola-print-artwork.png').catch(e=>setError(e.message))}><Download size={15}/>Download print file</button>}</div></article>)}</div>}
   {stage.key==='REVIEW'&&<div className="kw-callout" role="alert"><h3>Resolve the fulfillment issue</h3>{inHouse.filter(j=>j.last_error).map(j=><p key={j.id}><strong>{j.item?.product.title||'Keepsake'}:</strong> {j.last_error==='KEEPSAKES_STOCK_REVIEW'?'Stock or production availability changed. Update the product inventory, then retry this item.':j.last_error==='KEEPSAKES_LOB_ARTWORK_SIZE'?'The postcard print files exceeded the upload limit. Retry to prepare optimized print files; the photo dimensions and artwork stay unchanged.':j.last_error}</p>)}<p>Your saved artwork remains available above. After the failed item is recovered, confirmation and shipping steps will appear here.</p>{canProcess&&inHouse.some(j=>['FAILED','REQUIRES_REVIEW'].includes(j.status))&&<button className="ka-primary" disabled={busy} onClick={()=>act(()=>Promise.all(inHouse.filter(j=>['FAILED','REQUIRES_REVIEW'].includes(j.status)).map(j=>api.post(`${base}/orders/${id}/items/${j.id}/retry`,{}))),'Failed items queued for recovery. This page updates automatically.')}>Retry failed items</button>}</div>}
   {stage.key==='CONFIRM'&&<><label className="kw-confirm"><input type="checkbox" checked={checked} onChange={e=>setChecked(e.target.checked)} disabled={!canProcess||busy}/><span>I reviewed the artwork and delivery details, and confirmed stock and production capacity.</span></label><button className="ka-primary kw-next" disabled={!canProcess||busy||!checked} onClick={()=>progress('CONFIRM')}>{busy?'Confirming…':'Confirm in-house items & start fulfillment'}<ArrowRight size={17}/></button></>}
   {stage.key==='FULFILL'&&<><label className="kw-confirm"><input type="checkbox" checked={checked} onChange={e=>setChecked(e.target.checked)} disabled={!canProcess||busy}/><span>All in-house items in this order are printed, assembled and packed.</span></label><button className="ka-primary kw-next" disabled={!canProcess||busy||!checked} onClick={()=>progress('FULFILL')}>{busy?'Saving…':'Mark order fulfilled'}<ArrowRight size={17}/></button></>}
   {stage.key==='SHIP'&&<>
    <label>Shipping method<select aria-label="Shipping method" value={shippingMethod} onChange={e=>setShippingMethod(e.target.value)} disabled={!canProcess||busy}><option value="SHIPPO">Buy a Shippo label</option><option value="MANUAL">Ship manually · enter carrier tracking</option></select></label>
    {shippingMethod==='MANUAL'?<KeepsakesManualShipment orderId={id} writable={canProcess} onSaved={()=>{load();onChange();}}/>:<>
    {(data.order.snapshot.shipping?.measurementReviewRequired||packages.length>1)&&<KeepsakesOrderPackage data={data} writable={canProcess} onSaved={()=>{load();onChange();}}/>}
    {packages.length===1&&<div className="kw-combined"><Package size={22}/><div><strong>One package. One shipping label.</strong><p>This label covers all listed items in this order.</p></div></div>}
    {packages.length>1&&<p className="kw-callout">This order has {packages.length} packages based on its saved packing plan or requested recipient deliveries. Each package below lists exactly which items its label covers.</p>}
    {!data.order.snapshot.shipping?.measurementReviewRequired&&packages.map(parcel=><article className="kw-package" key={parcel.index}><div className="kw-package-head"><h3>{packages.length===1?'Your order’s package':`Package ${parcel.index+1} of ${packages.length}`}</h3><Package size={21}/></div><ul>{parcel.itemIndices.map(index=><li key={index}>{data.order.snapshot.items[index]?.product.title}{parcel.itemQuantities?.[index]?` · ${parcel.itemQuantities[index]} item(s)`:' · included'}</li>)}</ul><Address value={parcel.address||data.contact?.shippingAddress}/>
     {!parcel.label||parcel.label.status==='QUOTED'?<>{parcel.label?.status==='QUOTED'?<><div className="kw-rate"><span>{parcel.label.rate.carrier} · {parcel.label.rate.service}</span><strong>{money(parcel.label.rate.cents)}</strong></div><label className="kw-confirm"><input type="checkbox" checked={!!labelApproval[parcel.index]} onChange={e=>setLabelApproval(a=>({...a,[parcel.index]:e.target.checked}))} disabled={!canProcess||busy}/><span>I reviewed this package, address, service and {money(parcel.label.rate.cents)} label cost.</span></label><button disabled={!canProcess||busy||!labelApproval[parcel.index]} className="ka-primary" onClick={()=>act(()=>api.post(`${base}/shipping/orders/${id}/parcels/${parcel.index}/label`,{approved:true,rateId:parcel.label.rate.id,maxCents:parcel.label.rate.cents}),'Shipping label created for this package.')}>Create shipping label</button><button className="kw-text-button" disabled={!canProcess||busy} onClick={()=>act(()=>api.post(`${base}/shipping/orders/${id}/parcels/${parcel.index}/rate`,{}),'Current shipping rate loaded.')}>Refresh rate</button></>:<button disabled={!canProcess||busy} className="ka-primary" onClick={()=>act(()=>api.post(`${base}/shipping/orders/${id}/parcels/${parcel.index}/rate`,{}),'Review the service and cost before creating your label.')}>Get shipping rate</button>}</>:parcel.label.status==='READY'?<div className="kw-label-ready"><CheckCircle2 size={21}/><div><strong>Shipping label ready</strong><p>{parcel.label.tracking?.carrier} · {parcel.label.tracking?.trackingNumber}</p><a href={parcel.label.label_url} target="_blank" rel="noreferrer">Download shipping label</a></div></div>:<div className="kw-callout"><p>Label request: {human(parcel.label.status)}. Review the existing request before creating another label.</p><a href="/sales/keepsakes?tab=shipping">Review label request</a></div>}
    </article>)}
    {!packages.length&&inHouse.map(job=><fieldset className="kw-manual" key={job.id}><legend>{job.item.product.title} shipment</legend>{[['carrier','Carrier'],['trackingNumber','Tracking number'],['trackingUrl','HTTPS tracking link']].map(([key,label])=><label key={key}>{label}<input type={key==='trackingUrl'?'url':'text'} value={manual[job.id]?.[key]||''} onChange={e=>setManual(m=>({...m,[job.id]:{...m[job.id],[key]:e.target.value}}))}/></label>)}</fieldset>)}
    {(allLabelsReady||!packages.length)&&<div className="kw-dispatch"><label className="kw-confirm"><input type="checkbox" checked={checked} onChange={e=>setChecked(e.target.checked)} disabled={!canProcess||busy}/><span>All packages for this order have been handed to the carrier.</span></label><button className="ka-primary kw-next" disabled={!canProcess||busy||!checked} onClick={()=>progress('SHIP')}>{busy?'Saving…':'Mark order shipped'}<Truck size={17}/></button></div>}
    </>}<p className="kw-footnote">{data?.order?.mode==='LIVE'?'Shippo postage is purchased only after your approval.':'Staging uses Shippo test labels.'} Creating a label does not notify the customer that the order has shipped.</p>
   </>}
   {['DELIVERY','COMPLETE'].includes(stage.key)&&<>{data.manualShipment?<KeepsakesManualShipment orderId={id} shipment={data.manualShipment} writable={canProcess} onSaved={()=>{load();onChange();}}/>:<><div className="kw-delivery"><CheckCircle2 size={36}/><p>{stage.key==='COMPLETE'?(inHouse.length?'Delivery is confirmed. Your customer’s delivered email is queued.':'All work for this order is complete.'):'The shipping email is queued. Shippo will confirm delivery and notify you automatically.'}</p></div>{confirmedPackages.map(p=><article className="kw-package" key={p.index}><h3>{packages.length===1?'Shipment tracking':`Package ${p.index+1}`}</h3><p>{p.label.tracking?.carrier} · {p.label.tracking?.trackingNumber}</p><strong>{human(p.label.tracking?.status)}</strong><div className="ka-actions">{p.label.tracking?.trackingUrl&&<a href={p.label.tracking.trackingUrl} target="_blank" rel="noreferrer">Track shipment</a>}<button disabled={!canProcess||busy} onClick={()=>act(()=>api.post(`${base}/shipping/labels/${p.label.id}/refresh`,{}),'Tracking updated.')}>Refresh tracking</button></div>{canProcess&&data?.order?.mode!=='LIVE'&&stage.key!=='COMPLETE'&&<details><summary>Staging: test delivery</summary><p>No physical parcel moves. Use Shippo’s test response to verify the delivery notice and customer email.</p><button disabled={busy} onClick={()=>act(()=>api.post(`${base}/shipping/labels/${p.label.id}/simulate-tracking`,{status:'DELIVERED'}),'Shippo test delivery confirmed.')}>Simulate delivered</button></details>}</article>)}<p className="kw-footnote">Tracking updates automatically about every 15 minutes. You can also refresh it here.</p></>}</>}
   </>}
   {lane==='DIGITAL'&&<EditingOperations writable={canFulfill&&!orderHasGlobalHold(data.order,jobs)} orderId={id} onChange={()=>{load();onChange();}}/>}
   {lane==='INTEGRATION'&&<><p className="ka-eyebrow">FULFILLED BY INTEGRATION</p><h2>Provider fulfillment</h2><p>These items are processed separately from in-house shipping and digital editing.</p>{jobs.filter(j=>orderLane(j.provider)==='INTEGRATION').map(job=>job.provider==='LOB'?<KeepsakesPostcardReview key={job.id} job={job} writable={canProcess} onChange={()=>{load();onChange();}}/>:<article className="kw-package" key={job.id}><h3>{job.item.product.title}</h3><p>{job.provider} · {human(job.status)}</p>{job.provider==='LOB'&&job.item.recipients?.[job.recipient_index]&&<><p>Recipient {job.recipient_index+1} · Copy {(job.copy_index||0)+1}</p><Address value={job.item.recipients[job.recipient_index]}/><p>{job.item.recipients[job.recipient_index].message}</p></>}{job.artwork?.length>0&&<><Artwork job={job}/><button onClick={()=>api.download(`${base}/fulfillments/${job.id}/artwork/0`,'Lola-provider-artwork.png').catch(e=>setError(e.message))}>Download print artwork</button></>}{job.last_error&&<p role="alert">{job.last_error==='KEEPSAKES_LOB_ARTWORK_SIZE'?'The postcard print files were too large. Retry to use lossless optimized files at the same print dimensions.':job.last_error}</p>}{canProcess&&['FAILED','REQUIRES_REVIEW'].includes(job.status)&&<button className="ka-primary" disabled={busy} onClick={()=>act(()=>api.post(`${base}/orders/${id}/items/${job.id}/retry`,{}),'This item is queued for recovery. Other items are unchanged.')}>Retry this item</button>}{job.provider_order_id&&<p>Provider reference: {job.provider_order_id}</p>}{job.tracking?.map((t,index)=><p key={index}>{t.mailingDate?'Mailing date: '+t.mailingDate:''} {t.expectedDelivery?'Expected delivery: '+t.expectedDelivery:''} {t.trackingUrl&&<a href={t.trackingUrl} target="_blank" rel="noreferrer">Track this item</a>}</p>)}</article>)}</>}

   </section>}
   <details className="kw-history"><summary>Order history &amp; customer emails</summary><h3>Customer emails</h3>{data.notificationPolicy?.emailAllowed===false&&<p>{data.notificationPolicy?.testOnly?'This email is outside the staging test allowlist. Emails are limited to approved test inboxes.':'Order emails are paused. Review the production email configuration.'}</p>}{data.emails?.map(email=><p key={email.id}><Mail size={14}/> {email.subject} · {human(email.status)}{email.failure_code?` · ${email.failure_code}`:''}</p>)}<h3>Order history</h3><ol>{data.events?.map(event=><li key={event.id}><strong>{human(event.action)}</strong><p>{event.details?.message}</p><small>{new Date(event.created_at).toLocaleString()}</small></li>)}</ol></details>
   <KeepsakesOrderAdjustments data={data} writable={canManage} onChange={()=>{load();onChange();}}/>
  </div><aside className="kw-summary"><section><h2>Order summary</h2>{data.order.snapshot?.items?.map((item,index)=><div className="kw-summary-item" key={index}><span>{item.product.title}<small>Ordered {item.units}{item.cancelledUnits?` · Cancelled ${item.cancelledUnits} · Remaining ${remainingItemUnits(item)}`:''}</small><DropboxCaptureSources orderId={id} itemIndex={index} captures={data.captureSources?.[index]}/></span><strong>{money(item.product.retailCents*item.units)}</strong></div>)}<dl><div><dt>Products</dt><dd>{money(data.order.subtotal_cents)}</dd></div>{data.order.snapshot?.discount&&<div><dt>Discount · {data.order.snapshot.discount.code}</dt><dd>−{money(data.order.snapshot.discount.cents)}</dd></div>}<div><dt>Shipping</dt><dd>{money(data.order.shipping_cents)}</dd></div><div><dt>Tax</dt><dd>{money(data.order.tax_cents)}</dd></div><div className="kw-total"><dt>Total originally paid</dt><dd>{money(data.order.total_cents)}</dd></div>{data.order.refunded_cents>0&&<div><dt>Refunded</dt><dd>{money(data.order.refunded_cents)}</dd></div>}</dl></section><section><h2>Customer &amp; delivery</h2><p>{data.contact?.email}</p><Address value={data.contact?.shippingAddress||inHouse[0]?.item.shippingAddress}/></section></aside></div>}
 </section>;
}
