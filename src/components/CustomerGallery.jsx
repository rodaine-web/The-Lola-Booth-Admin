import {useEffect,useState,useRef} from 'react';
import {formatDateOnly} from '../utils/display.js';
function Capture({eventId,media,apiOrigin,onError}){
 const [src,setSrc]=useState('');
 useEffect(()=>{let alive=true,url;fetch(`${apiOrigin}/public/client/events/${eventId}/gallery/media/${media.id}`,{credentials:'include',cache:'no-store'}).then(async response=>{if(!response.ok)throw Error('Capture preview unavailable. Refresh or sign in again.');url=URL.createObjectURL(await response.blob());if(alive)setSrc(url);else URL.revokeObjectURL(url);}).catch(error=>{if(alive)onError(error.message);});return()=>{alive=false;if(url)URL.revokeObjectURL(url);};},[eventId,media.id,apiOrigin]);
 return src?(media.mediaType==='VIDEO'?<video controls playsInline preload="metadata" src={src} aria-label={media.filename}/>:<img src={src} alt="Your event capture" loading="lazy"/>):<p>Loading capture…</p>;
}
export default function CustomerGallery({eventId,apiOrigin,onDownload,onKeepsakes}){
 const generation=useRef(0);
 const [open,setOpen]=useState(false),[data,setData]=useState(null),[error,setError]=useState(''),[page,setPage]=useState(0),[ordering,setOrdering]=useState(false);
 useEffect(()=>{generation.current++;setOpen(false);setData(null);setError('');setPage(0);},[eventId]);
 async function load(){const current=++generation.current;setError('');try{const r=await fetch(`${apiOrigin}/public/client/events/${eventId}/gallery`,{credentials:'include',cache:'no-store'});if(!r.ok)throw Error('Your gallery is not published, has expired, or needs a fresh sign-in. Contact LOLA for help.');const payload=await r.json();if(current!==generation.current)return;setData(payload);setOpen(true);}catch(e){if(current===generation.current)setError(e.message);}}
 async function order(kind){
  setError('');setOrdering(true);
  try{await onKeepsakes(kind);}catch(err){setError(err.message);setOrdering(false);}
 }
 return <><p>View your full event gallery after LOLA publishes it.</p><button className="workspace-text-action" onClick={load}>View gallery →</button>{error&&<p role="alert">{error}</p>}{open&&data&&<div><p>Available through {formatDateOnly(data.expiresAt)}.</p>{onKeepsakes&&data.media.some(item=>item.mediaType==='IMAGE')&&<>
 <div className="workspace-gallery-products">
  <article><h3>Photo Book</h3><p>A hardcover collection of favorite moments.</p><p>$149.99 before shipping</p><button disabled={ordering} onClick={()=>order('BOOK')}>Create a photo book</button></article>
  <article><h3>Premium Event Album</h3><p>A layflat album for the whole event.</p><p>$499.99 before shipping</p><button disabled={ordering} onClick={()=>order('ALBUM')}>Start an album</button></article>
 </div>
 <p>Choose your photos. Lola designs the pages and sends a proof.</p>
 <button disabled={ordering} onClick={()=>order()}>Shop all keepsakes</button></>}{data.allowZip&&<button onClick={()=>onDownload('/gallery/zip','LOLA-Event-Gallery.zip')}>Download event ZIP</button>}<div className="customer-photo-grid">{data.media.slice(page*12,page*12+12).map(media=><article key={media.id}><Capture eventId={eventId} media={media} apiOrigin={apiOrigin} onError={setError}/>{data.allowDownload&&<button onClick={()=>onDownload(`/gallery/media/${media.id}/download`,media.filename)}>Download {media.mediaType==='VIDEO'?'video':'photo'}</button>}</article>)}</div><button disabled={page===0} onClick={()=>setPage(p=>p-1)}>Previous</button><button disabled={(page+1)*12>=data.media.length} onClick={()=>setPage(p=>p+1)}>Next</button><button onClick={()=>setOpen(false)}>Close gallery</button></div>}</>;
}
