import {useEffect,useState} from 'react';
import {api} from '../api/client.js';
import {layoutProducts} from '../../shared/keepsakes-event-layouts.js';
import './keepsakes-event-shop.css';

const order=['postcard','keychain','magnet','jacketed-print','framed-photo','acrylic-display','metal-print','premium-acrylic'];
const orientations={landscape:'Landscape · 4×6',portrait:'Portrait · 6×4',square:'Square'};
function fileData(file){
 return new Promise((resolve,reject)=>{
  const reader=new FileReader();
  reader.onload=()=>resolve(String(reader.result).split(',')[1]);
  reader.onerror=()=>reject(new Error('Could not read this image.'));
  reader.readAsDataURL(file);
 });
}
function guess(file,product){
 const name=file.name.toLowerCase().replace(/\.[^.]+$/,'');
 const orientation=product==='keychain'?'square':/portrait|6\s*[x×]\s*4/.test(name)?'portrait':/square/.test(name)?'square':'landscape';
 const count=Number(name.match(/(?:^|[^a-z0-9])([1-4])(?:[-_ ]*(?:photos?|images?))?$/)?.[1]||1);
 return {orientation,count,label:'',enabled:false};
}
function SampleRow({sample,path,updated,removed}){
 const [image,setImage]=useState('');
 const [draft,setDraft]=useState({orientation:sample.orientation,count:sample.photo_count,label:sample.label,enabled:sample.enabled});
 const [error,setError]=useState('');
 const [busy,setBusy]=useState(false);
 useEffect(()=>{
  let active=true,url;
  api.blob(`${path}/${sample.id}/image`).then(blob=>{
   if(active){url=URL.createObjectURL(blob);setImage(url);}
  }).catch(e=>{if(active)setError(e.message);});
  return()=>{active=false;if(url)URL.revokeObjectURL(url);};
 },[path,sample.id]);
 async function save(event){
  event.preventDefault();setBusy(true);setError('');
  try { updated((await api.patch(`${path}/${sample.id}`,{...draft,revision:sample.revision})).sample); }
  catch(error){setError(error.message);}
  finally{setBusy(false);}
 }
 async function remove(){
  if(!window.confirm('Remove this product sample from the event?'))return;
  setBusy(true);setError('');
  try {await api.delete(`${path}/${sample.id}/${sample.revision}`);removed(sample.id);}
  catch(error){setError(error.message);}
  finally{setBusy(false);}
 }
 return <form className="panel" onSubmit={save}>
  {image?<img className="event-sample-image" src={image} alt="Uploaded product sample"/>:<p>Loading sample…</p>}
  <label>Orientation<select value={draft.orientation} onChange={e=>setDraft({...draft,orientation:e.target.value})}>
   {Object.entries(orientations).map(([value,label])=><option value={value} key={value}>{label}</option>)}
  </select></label>
  <label>Photos<select value={draft.count} onChange={e=>setDraft({...draft,count:Number(e.target.value)})}>
   {[1,2,3,4].map(count=><option key={count}>{count}</option>)}
  </select></label>
  <label>Customer label<input value={draft.label} maxLength={140} onChange={e=>setDraft({...draft,label:e.target.value})}/></label>
  <label><input type="checkbox" checked={draft.enabled} onChange={e=>setDraft({...draft,enabled:e.target.checked})}/> Available in shop</label>
  <div><button disabled={busy}>Save listing</button> <button type="button" disabled={busy} onClick={remove}>Remove</button></div>
  {error&&<p role="alert">{error}</p>}
 </form>;
}
function ProductSamples({product,samples,path,updated,removed}){
 const [busy,setBusy]=useState(false);
 const [status,setStatus]=useState('');
 async function upload(files){
  setBusy(true);setStatus('');
  const errors=[];
  for(const file of files.slice(0,6-samples.length)){
   try{
    if(file.size>9_000_000)throw new Error('Maximum file size is 9 MB.');
    const image=await fileData(file);
    updated((await api.post(`${path}/${product}`,{...guess(file,product),image})).sample);
   }catch(error){errors.push(`${file.name}: ${error.message}`);}
  }
  if(files.length>6-samples.length)errors.push('Extra files skipped. Each product can hold six samples.');
  setStatus(errors.join(' '));setBusy(false);
 }
 return <section className="panel">
  <h3>{layoutProducts[product]}</h3><p>{samples.length} of 6 images</p>
  <label>Upload product samples<input type="file" multiple accept="image/jpeg,image/png,image/webp"
   disabled={busy||samples.length>=6} onChange={event=>{
    const files=Array.from(event.target.files);event.target.value='';if(files.length)upload(files);
   }}/></label>
  {busy&&<p role="status">Saving product samples…</p>}
  {status&&<p role="alert">{status}</p>}
  <div className="event-sample-grid">{samples.map(sample=><SampleRow key={sample.id} sample={sample} path={path} updated={updated} removed={removed}/>)}</div>
 </section>;
}
function EventTestOrders({base}){
 const [result,setResult]=useState(null);
 const [error,setError]=useState('');
 async function load(){
  setError('');
  try{setResult((await api.get(`${base}/event-test-orders`)).orders);}
  catch(error){setError(error.message);}
 }
 return <section className="panel">
  <h3>Staging test orders</h3>
  <button type="button" onClick={load}>Load test orders</button>
  {error&&<p role="alert">{error}</p>}
  {result?.length===0&&<p>No test orders for this event.</p>}
  {result?.map(order=><article key={order.id}>
   <h4>Order {order.id}</h4>
   <ul>{order.items.map(({design,captures},index)=><li key={index}>
    {layoutProducts[design.product]} · {design.orientation} · {design.label||`Design ${design.id}`}
    <ol>{captures.map(capture=><li key={capture.id}>{capture.label||'Capture'} · {capture.mediaId||capture.id}</li>)}</ol>
   </li>)}</ul>
  </article>)}
 </section>;
}
function GalleryStoreLaunch({base}){
 const path=`${base}/event-store`;
 const [status,setStatus]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 useEffect(()=>{
  let active=true;
  api.get(path).then(data=>{if(active)setStatus(data);}).catch(e=>{if(active)setError(e.message);});
  return()=>{active=false;};
 },[path]);
 async function change(){
  setBusy(true);setError('');
  try{setStatus(await api.put(path,{live:!status.live}));}
  catch(e){setError(e.message);}
  finally{setBusy(false);}
 }
 return <section className="panel">
  <h3>Gallery storefront</h3>
  {status&&<p>{status.live?'Live for this gallery.':'This gallery has not launched.'}</p>}
  {status&&!status.ready&&!status.live&&<p>Production checkout is still being configured.</p>}
  {status&&<button type="button" disabled={busy||(!status.live&&!status.ready)} onClick={change}>
   {status.live?'Pause this gallery storefront':'Launch this gallery storefront'}
  </button>}
  {error&&<p role="alert">{error}</p>}
 </section>;
}

export default function KeepsakesEventSamplesAdmin({base,showTestOrders=true}){
 const path=`${base}/event-samples`;
 const [samples,setSamples]=useState(null);
 const [error,setError]=useState('');
 useEffect(()=>{
  let active=true;
  api.get(path).then(result=>{if(active)setSamples(result.samples);}).catch(e=>{if(active)setError(e.message);});
  return()=>{active=false;};
 },[path]);
 const updated=sample=>setSamples(rows=>[...rows.filter(row=>row.id!==sample.id),sample].sort((a,b)=>a.slot-b.slot));
 const removed=id=>setSamples(rows=>rows.filter(row=>row.id!==id));
 return <section>
  <h2>Keepsakes Product Samples</h2>
  {!showTestOrders&&<GalleryStoreLaunch base={base}/>}
  <p>Upload the finished product images customers should see. Filenames like <code>frame-landscape-3.jpg</code> suggest an orientation and photo count. Review the labels and enable each sample to show it in the shop.</p>
  {error&&<p role="alert">{error}</p>}
  {!samples&&!error&&<p role="status">Loading product samples…</p>}
  {samples&&order.map(product=><ProductSamples key={product} product={product} path={path}
   samples={samples.filter(sample=>sample.product===product)} updated={updated} removed={removed}/>)}
  {showTestOrders&&<EventTestOrders base={base}/>}
 </section>;
}
