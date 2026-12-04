import GalleryBookOffers from './GalleryBookOffers.jsx';
import {useEffect,useState,useRef} from 'react';
import {formatDateOnly} from '../utils/display.js';
function Capture({eventId,media,apiOrigin,onError}){
 const [src,setSrc]=useState('');
 useEffect(()=>{let alive=true,url;fetch(`${apiOrigin}/public/client/events/${eventId}/gallery/media/${media.id}`,{credentials:'include',cache:'no-store'}).then(async response=>{if(!response.ok)throw Error('Capture preview unavailable. Refresh or sign in again.');url=URL.createObjectURL(await response.blob());if(alive)setSrc(url);else URL.revokeObjectURL(url);}).catch(error=>{if(alive)onError(error.message);});return()=>{alive=false;if(url)URL.revokeObjectURL(url);};},[eventId,media.id,apiOrigin]);
 return src?(media.mediaType==='VIDEO'?<video controls playsInline preload="metadata" src={src} aria-label={media.filename}/>:<img src={src} alt="Your event capture" loading="lazy"/>):<p>Loading capture…</p>;
}
export default function CustomerGallery({eventId,apiOrigin,onDownload,onKeepsakes}){
 const generation=useRef(0);
 const [open,setOpen]=useState(false),[data,setData]=useState(null),[error,setError]=useState(''),[page,setPage]=useState(0),[ordering,setOrdering]=useState(false),[favorites,setFavorites]=useState([]),[favoritesOnly,setFavoritesOnly]=useState(false);
 useEffect(()=>{generation.current++;setOpen(false);setData(null);setError('');setPage(0);setFavorites([]);setFavoritesOnly(false);},[eventId]);
 async function load(){const current=++generation.current;setError('');try{const r=await fetch(`${apiOrigin}/public/client/events/${eventId}/gallery`,{credentials:'include',cache:'no-store'});if(!r.ok)throw Error('Your gallery is not published, has expired, or needs a fresh sign-in. Contact LOLA for help.');const payload=await r.json();if(current!==generation.current)return;setData(payload);setOpen(true);}catch(e){if(current===generation.current)setError(e.message);}}
 async function order(kind){
  setError('');setOrdering(true);
  try{await onKeepsakes(kind);}catch(err){setError(err.message);setOrdering(false);}
 }
 const photos=data?.media.filter(media=>!favoritesOnly||favorites.includes(media.id))||[];
 return <><p>View your full event gallery after LOLA publishes it.</p><button className="workspace-text-action" onClick={load}>View gallery →</button>{error&&<p role="alert">{error}</p>}{open&&data&&<div className="workspace-event-gallery"><header className="workspace-gallery-heading">
 <div><span>Private gallery</span><h3>{data.title}</h3><p>{data.media.length} captures · Available through {formatDateOnly(data.expiresAt)}</p></div>
 {data.allowZip&&<button onClick={()=>onDownload('/gallery/zip','LOLA-Event-Gallery.zip')}>Download all</button>}
 </header>{onKeepsakes&&data.media.some(item=>item.mediaType==='IMAGE')&&<>
 <GalleryBookOffers onOrder={order} disabled={ordering}/>
 <p>Choose your photos. Lola designs the pages and sends a proof.</p>
 <button disabled={ordering} onClick={()=>order()}>Shop all keepsakes</button></>}<div className="workspace-gallery-filters"><button aria-pressed={!favoritesOnly} onClick={()=>{setPage(0);setFavoritesOnly(false);}}>All photos</button><button aria-pressed={favoritesOnly} onClick={()=>{setPage(0);setFavoritesOnly(true);}}>Favorites</button></div>
 {favoritesOnly&&!photos.length&&<p role="status">No favorites yet.</p>}
 <div className="customer-photo-grid">{photos.slice(page*12,page*12+12).map(media=><article key={media.id}><Capture eventId={eventId} media={media} apiOrigin={apiOrigin} onError={setError}/><button aria-pressed={favorites.includes(media.id)} onClick={()=>{
  if(favoritesOnly)setPage(0);
  setFavorites(ids=>ids.includes(media.id)?ids.filter(id=>id!==media.id):[...ids,media.id]);
 }}>{favorites.includes(media.id)?'Liked':'Like'}</button>{data.allowDownload&&<button onClick={()=>onDownload(`/gallery/media/${media.id}/download`,media.filename)}>Download {media.mediaType==='VIDEO'?'video':'photo'}</button>}</article>)}</div><button disabled={page===0} onClick={()=>setPage(p=>p-1)}>Previous</button><button disabled={(page+1)*12>=photos.length} onClick={()=>setPage(p=>p+1)}>Next</button><button onClick={()=>setOpen(false)}>Close gallery</button></div>}</>;
}
