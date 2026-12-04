import {useEffect,useRef,useState} from 'react';
import {Link,useLocation,useNavigate} from 'react-router-dom';
import {ArrowLeft,ArrowRight,Link as LinkIcon,Mail,Phone,LockKeyhole,Heart,Download,Share2} from 'lucide-react';
import {photoRequest,useKeepsakesPhotos,GuestPhoto} from '../contexts/KeepsakesPhotos.jsx';
import {normalizePhotoLookup,PHOTO_LOOKUP_MESSAGE} from '../../shared/keepsakes-photo-access.js';
import {lolaOrigins} from '../../shared/keepsakes-host.js';
const getLink=value=>{try{const u=new URL(value.trim());if(u.protocol!=='https:'||u.username||u.password||u.port||u.hash||!['gallery.thelolabooth.com','staginggallery.thelolabooth.com',location.hostname].includes(u.hostname))return null;return /^\/gallery\/(photo|p|a)\/([\w-]{20,200})\/?$/.exec(u.pathname);}catch{return null;}};
export function FindPhotos({journeyBase='/shop',onShop}){
 const [tab,setTab]=useState('LINK'),[value,setValue]=useState(''),[email,setEmail]=useState(''),[lookup,setLookup]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const {accept}=useKeepsakesPhotos(),navigate=useNavigate();
 async function submit(e){e.preventDefault();setError('');
  if(tab==='PHONE'&&!normalizePhotoLookup('SMS',value)){setError('Enter a valid phone number, including the country code for numbers outside the US.');return;}
  if(tab==='EMAIL'&&!normalizePhotoLookup('EMAIL',value)){setError('Enter a valid email address.');return;}
  setBusy(true);try{
   if(tab==='LINK'){const link=getLink(value);if(!link)throw Error('Enter the complete secure photo or gallery link from The Lola Booth.');const session=await photoRequest('link',{type:link[1],token:link[2]});accept(session.token);navigate(`${journeyBase}/memories`,{state:{openPhoto:link[1]==='photo'}});}
   else if(tab==='PHONE'){
    if(!lookup){let sessionToken;try{sessionToken=sessionStorage.getItem('lola-guest-retrieval-session')||undefined;}catch{}const result=await photoRequest('phone/retrieval/start',{phone:value,...(sessionToken?{sessionToken}:{})});try{sessionStorage.setItem('lola-guest-retrieval-session',result.sessionToken);}catch{}setLookup(result);}
    else{await photoRequest('phone/retrieval/confirm',{challenge:lookup.challenge,sessionToken:lookup.sessionToken,email});setEmail('');navigate(`${journeyBase}/check-email`,{state:{retrieval:true}});}
   }
   else{const request={channel:tab,value};await photoRequest('request',request);navigate(`${journeyBase}/check-email`,{state:{request}});}
  }catch(e){setError(e.message);}finally{setBusy(false);}
 }
 const returning=lookup?.mode==='RETURNING'&&!!lookup.maskedEmail;
 return <section className="shop-find"><div><p className="shop-kicker">THE LOLA KEEPSAKES</p><h1>Find My Photos</h1><p>Access your Lola Booth event photos and turn your favorite moments into keepsakes.</p><form onSubmit={submit} className="shop-find-form"><div className="shop-lookup-tabs" role="tablist" aria-label="Find photos using">{[['LINK',LinkIcon,'Photo Link'],['EMAIL',Mail,'Email'],['PHONE',Phone,'Phone']].map(([id,Icon,title])=><button type="button" key={id} disabled={busy} role="tab" aria-selected={tab===id} onClick={()=>{setTab(id);setValue('');setEmail('');setLookup(null);setError('');}}><Icon size={18}/>{title}</button>)}</div><h2>{tab==='LINK'?'Paste Your Photo Link':tab==='EMAIL'?'Request Your Secure Collection':returning?'Welcome Back!':lookup?'Add Your Retrieval Email':'Find Photos by Phone'}</h2><label htmlFor="shop-lookup">{tab==='LINK'?'Your secure Lola Booth photo link':tab==='EMAIL'?'Your email address':'Your phone number'}</label><input id="shop-lookup" required disabled={busy} type={tab==='LINK'?'url':tab==='EMAIL'?'email':'tel'} autoComplete={tab==='EMAIL'?'email':tab==='PHONE'?'tel':'off'} value={value} onChange={e=>{setValue(e.target.value);setLookup(null);setEmail('');}} placeholder={tab==='LINK'?'https://gallery.thelolabooth.com/gallery/photo/…':tab==='EMAIL'?'you@example.com':'+1 (312) 555-0123'}/>{tab==='PHONE'&&<>{returning&&<div className="shop-retrieval-hint"><p>We have an email associated with this phone number.</p><p>Email on file: <strong>{lookup.maskedEmail}</strong></p></div>}{lookup&&<><label htmlFor="shop-retrieval-email">{returning?'Confirm Your Email Address':'Your retrieval email address'}</label><input id="shop-retrieval-email" type="email" autoComplete="email" maxLength={254} disabled={busy} required value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com"/><p>Enter your full email address to receive a secure link to your photos.</p><p><strong>Can't access this email?</strong> <a href={lolaOrigins(import.meta.env.VITE_APP_ENV).website+'/contact.html'}>Contact support</a> for an Admin-assisted correction.</p></>}<p>We’ll send eligible photo links by email. No SMS is sent by Find My Photos.</p></>}{error&&<p role="alert">{error}</p>}<button className="shop-button" disabled={busy}>{busy?'Please wait…':tab==='LINK'?'Find My Photos':tab==='PHONE'?lookup?'Confirm & Send My Photos':'Continue':'Send My Secure Link'}<ArrowRight size={18}/></button><p className="shop-privacy"><LockKeyhole size={20}/><span><strong>Secure Photo Access</strong>No photographs are displayed until you open a valid photo link.</span></p></form></div><img src="/assets/keepsakes/approved/hero.webp" alt="Lola Keepsakes illustrative product collection"/></section>;
}
export function CheckEmail({journeyBase='/shop',onShop}){const {state}=useLocation(),[status,setStatus]=useState(''),[busy,setBusy]=useState(false);async function resend(){setBusy(true);try{await photoRequest('request',state.request);setStatus(PHOTO_LOOKUP_MESSAGE+' Please allow two minutes between requests.');}catch{setStatus('Please try again shortly.');}finally{setBusy(false);}}return <section className="shop-find"><img src="/assets/keepsakes/approved/hero.webp" alt="The Lola Keepsakes collection"/><div><p className="shop-kicker">THE LOLA KEEPSAKES</p><h1>{(state?.retrieval||state?.request?.channel==='PHONE')?'Photo Link Requested':'Check Your Email'}</h1><p>{PHOTO_LOOKUP_MESSAGE}</p><div className="shop-find-form"><h2>What Happens Next</h2><ol><li>Check your inbox, spam and promotions folders.</li><li>Open your secure link within 30 minutes.</li><li>Download or share your included photos, or create a personalized keepsake.</li></ol></div>{state?.request&&<button className="shop-button" disabled={busy} onClick={resend}>{busy?'Please wait…':'Resend Email'}</button>}{status&&<p role="status">{status}</p>}<p><Link to={journeyBase==='/photos'?'/find-photos':'/shop/find-photos'}>Try different details</Link> · <Link to={journeyBase==='/photos'?'/find-photos':'/shop/find-photos'}>Use your photo link</Link> · <a href={lolaOrigins(import.meta.env.VITE_APP_ENV).website+'/contact.html'}>Contact support</a></p></div></section>;}
export function RedeemPhotos({journeyBase='/shop',onShop}){const {accept}=useKeepsakesPhotos(),navigate=useNavigate(),[code]=useState(()=>new URLSearchParams(window.location.hash.slice(1)).get('code')),[error,setError]=useState(''),[busy,setBusy]=useState(false);useEffect(()=>{window.history.replaceState(null,'',`${journeyBase}/access`);},[]);async function open(){setBusy(true);try{const data=await photoRequest('redeem',{code});accept(data.token);navigate(`${journeyBase}/memories`,{replace:true});}catch(e){setError(e.message);}finally{setBusy(false);}}return <section className="shop-banner shop-information"><p className="shop-kicker">THE LOLA KEEPSAKES</p><h1>Your Lola Memories Await</h1><p>Open your secure photo collection. This email link can be used once.</p>{code&&!error?<button className="shop-button" disabled={busy} onClick={open}>{busy?'Opening…':'View My Photos'}<ArrowRight size={18}/></button>:<p role="alert">{error||'Request a new link to open your collection.'}</p>}<p><Link to={journeyBase==='/photos'?'/find-photos':'/shop/find-photos'}>Request a new photo link</Link></p></section>;}
export function Memories({journeyBase='/shop',onShop}){
 const {collection,setSelected,error,loading,hasSession,downloadPhoto}=useKeepsakesPhotos();
 const [favorites,setFavorites]=useState([]),[albumId,setAlbumId]=useState(null),[photoId,setPhotoId]=useState(null);
 const [notice,setNotice]=useState(''),[working,setWorking]=useState(false),[onlyFavorites,setOnlyFavorites]=useState(false);
 const location=useLocation(),navigate=useNavigate(),touchStart=useRef(null);
 const albums=collection?.albums||[], assets=collection?.assets||[];
 const galleryPhotos=albums.map(album=>{
  const unique=new Map();
  for(const asset of assets.filter(item=>item.albumId===album.id&&item.kind!=='EXTRACTED_CROP')){
   const key=asset.sessionId||asset.id;
   if(!unique.has(key)||['BRANDED_STRIP','COMPOSITE'].includes(asset.kind))unique.set(key,asset);
  }
  return {...album,photos:[...unique.values()]};
 }).filter(album=>album.photos.length);
 const client=collection?.audience==='CLIENT';
 const album=galleryPhotos.find(item=>item.id===albumId)||(location.state?.openPhoto&&galleryPhotos.length===1?galleryPhotos[0]:null)||(client&&galleryPhotos.length===1&&albumId!==false?galleryPhotos[0]:null);
 const photos=album?.photos||[];
 const current=photos.findIndex(photo=>photo.id===photoId);
 const position=current<0?0:current, asset=photos[position];
 function openBoundProduct(kind){
  if(onShop)onShop(photos.map(photo=>photo.id),kind);
  else navigate('/shop/products/photo-book?kind='+kind);
 }
 function toggleFavorite(id){setFavorites(ids=>ids.includes(id)?ids.filter(value=>value!==id):[...ids,id]);}
 function move(offset){if(photos.length)setPhotoId(photos[(position+offset+photos.length)%photos.length].id);}
 function order(){if(!asset)return;setSelected([asset.id]);if(onShop)onShop([asset.id]);else navigate('/shop/collection');}
 async function deliver(share){
  setWorking(true);setNotice('');
  try{
   const file=await downloadPhoto(asset);
   if(share&&navigator.canShare?.({files:[file]})){await navigator.share({files:[file],title:'My Lola Booth photo'});return;}
   const url=URL.createObjectURL(file),link=document.createElement('a');
   link.href=url;link.download=file.name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
   if(share)setNotice('Your photo was downloaded. You can share the file from your device.');
  }catch(e){if(e.name!=='AbortError')setNotice(e.message||'The photo could not be downloaded.');}
  finally{setWorking(false);}
 }
 if(loading)return <p className="shop-status" role="status">Loading your photos…</p>;
 if(!hasSession||error)return <section className="shop-banner"><h1>Find Your Lola Memories</h1>{error&&<p role="alert">{error}</p>}<Link className="shop-button" to={journeyBase==='/photos'?'/find-photos':'/shop/find-photos'}>Find My Photos</Link></section>;
 const date=album=>album.event_date&&new Intl.DateTimeFormat('en-US',{dateStyle:'long',timeZone:'UTC'}).format(new Date(album.event_date));
 if(!album)return <section className="shop-section shop-memory-events lola-event-library"><Link className="lola-gallery-back" to={journeyBase==='/photos'?'/':'/shop/find-photos'}>Gallery</Link><h1>Your <em>events</em></h1><p className="lola-event-intro">Choose an event to see your photos.</p>
  {galleryPhotos.map(event=><article key={event.id} className="lola-event-card">
   <GuestPhoto asset={event.photos[0]} alt="" />
   <div><h2>{event.title}</h2>{date(event)&&<p>{date(event)}</p>}<p>{event.photos.length} {event.photos.length===1?'photo':'photos'}</p>
   <button className="shop-button" onClick={()=>{setAlbumId(event.id);setPhotoId(client?null:event.photos[0].id);setNotice('');}}>View photos <ArrowRight size={18}/></button></div>
  </article>)}
  {!galleryPhotos.length&&<p role="status">These photos are no longer available. Please contact your event host.</p>}
 </section>;
 if(client&&photoId===null)return <section className="shop-section shop-memory-events">
  <span>Private event gallery</span>
  <h1>{album.title}</h1>
  <p>{[date(album),`${photos.length} ${photos.length===1?'photo':'photos'}`].filter(Boolean).join(' · ')}</p>
  <div className="lola-bound-offers" aria-label="Photo book and album ordering">
   <article><h2>Photo Book</h2><p>A hardcover collection of your favorite moments. Lola designs the pages and sends a proof.</p><p>$149.99 before shipping</p><button className="shop-button" onClick={()=>openBoundProduct('BOOK')}>Create a photo book</button></article>
   <article><h2>Premium Event Album</h2><p>A premium layflat album for the whole event. Lola designs the spreads and sends a proof.</p><p>$499.99 before shipping</p><button className="shop-button" onClick={()=>openBoundProduct('ALBUM')}>Start an album</button></article>
  </div>
  <div className="shop-filter"><button aria-pressed={!onlyFavorites} onClick={()=>setOnlyFavorites(false)}>All photos</button><button aria-pressed={onlyFavorites} onClick={()=>setOnlyFavorites(true)}>Favorites</button></div>
  <div className="shop-memory-grid">{photos.filter(photo=>!onlyFavorites||favorites.includes(photo.id)).map(photo=><article key={photo.id}>
    <button className="shop-photo-select" aria-label={`Open ${photo.label}`} onClick={()=>setPhotoId(photo.id)}><GuestPhoto asset={photo} alt={photo.label}/></button>
    <button className="shop-favorite" aria-pressed={favorites.includes(photo.id)} aria-label={`Like ${photo.label}`} onClick={()=>toggleFavorite(photo.id)}><Heart size={18} fill={favorites.includes(photo.id)?'currentColor':'none'}/></button>
  </article>)}</div>
  {onlyFavorites&&!photos.some(photo=>favorites.includes(photo.id))&&<p role="status">No favorites yet.</p>}
 </section>;
 return <section className="shop-section lola-memory-viewer" data-single={photos.length===1} onKeyDown={event=>{
  if(event.key==='ArrowLeft'||event.key==='ArrowRight'){event.preventDefault();move(event.key==='ArrowLeft'?-1:1);}
 }}>
  <button className="lola-gallery-back" onClick={()=>{if(!client)setAlbumId(false);setPhotoId(null);setNotice('');navigate(location.pathname,{replace:true,state:null});}}>{client?'← Back to gallery':'← Your events'}</button>
  <div className="lola-viewer-heading">
   <div><h1>{album.title}</h1>{date(album)&&<p>{date(album)}</p>}</div>
   <p className="lola-viewer-count" aria-live="polite">{position+1} of {photos.length}</p>
  </div>
  <div className="lola-photo-stage" onTouchStart={e=>{touchStart.current=e.touches[0].clientX;}} onTouchEnd={e=>{
   const delta=e.changedTouches[0].clientX-touchStart.current;if(Math.abs(delta)>50)move(delta>0?-1:1);
  }}>
   {photos.length>1&&<button aria-label="Previous photo" onClick={()=>move(-1)}><ArrowLeft size={20}/></button>}
   <GuestPhoto asset={asset} alt={`Event photo ${position+1}`} />
   {photos.length>1&&<button aria-label="Next photo" onClick={()=>move(1)}><ArrowRight size={20}/></button>}
  </div>
  <div className="lola-viewer-actions">
   <button aria-pressed={favorites.includes(asset.id)} onClick={()=>toggleFavorite(asset.id)}><Heart size={18}/> {favorites.includes(asset.id)?'Liked':'Like'}</button>
   {asset.canDownload&&<><button disabled={working} onClick={()=>deliver(false)}><Download size={18}/> Download</button><button disabled={working} onClick={()=>deliver(true)}><Share2 size={18}/> Share</button></>}
   <button className="lola-order-keepsakes" onClick={order}>Order Keepsakes <ArrowRight size={18}/></button>
  </div>
  {notice&&<p className="lola-viewer-notice" role="status">{notice}</p>}
  {photos.length>1&&<div className="lola-photo-thumbnails" aria-label="Event photos">
   {photos.map((photo,i)=><button key={photo.id} aria-label={`Open photo ${i+1}`} aria-pressed={photo.id===asset.id} onClick={()=>setPhotoId(photo.id)}><GuestPhoto asset={photo} alt="" /></button>)}
  </div>}
 </section>;
}

export function TransferPhotos({target='SHOP',destination='/shop/collection'}){
 const {accept,setSelected}=useKeepsakesPhotos(),navigate=useNavigate(),[transfer]=useState(()=>new URLSearchParams(window.location.hash.slice(1))),code=transfer.get('code'),kind=transfer.get('kind'),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 useEffect(()=>{window.history.replaceState(null,'',window.location.pathname);},[]);
 async function open(){setBusy(true);try{const data=await photoRequest('handoff/redeem',{code,target});accept(data.token);setSelected(data.selected);navigate(target==='SHOP'&&['BOOK','ALBUM'].includes(kind)?'/shop/products/photo-book?kind='+kind:destination,{replace:true});}catch(e){setError(e.message);}finally{setBusy(false);}}
 return <section className="shop-banner shop-information"><h1>Your photos, ready for keepsakes</h1><p>Continue with the photographs you selected. This transfer expires in two minutes and can be opened once.</p>{error?<p role="alert">{error}</p>:<button className="shop-button" onClick={open} disabled={busy||!code}>{busy?'Opening…':'Continue with my photos'}</button>}</section>;
}
