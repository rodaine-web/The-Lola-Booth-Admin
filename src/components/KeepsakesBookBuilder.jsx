import {keepsakesExample} from '../../shared/keepsakes-core-catalogue.js';
import {useEffect,useState} from 'react';
import {Link,useSearchParams} from 'react-router-dom';
import {useKeepsakesPhotos,GuestPhoto} from '../contexts/KeepsakesPhotos.jsx';
import {balancedBooks} from '../../shared/keepsakes-books.js';
const money=c=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(c/100);
const stagingPreview = typeof window !== 'undefined' && window.location.hostname.startsWith('staging');
function usePageArtwork(keys,commerce){
 const [artwork,setArtwork]=useState({});
 useEffect(()=>{
  if(!keys)return;
  let cancelled=false;
  const urls=[];
  Promise.all(keys.split(',').map(async key=>{
   try {
    const blob=await commerce(`page-artwork/${key}`);
    if(cancelled||!blob)return null;
    const url=URL.createObjectURL(blob);
    urls.push(url);
    return [key,url];
   } catch {return null;}
  })).then(entries=>{if(!cancelled)setArtwork(Object.fromEntries(entries.filter(Boolean)));});
  return ()=>{cancelled=true;urls.forEach(url=>URL.revokeObjectURL(url));};
 },[keys,commerce]);
 return artwork;
}
export default function KeepsakesBookBuilder(){
 const [params]=useSearchParams(), kind=params.get('kind');
 return stagingPreview&&['BOOK','ALBUM'].includes(kind)?<KeepsakePhotoSelection key={kind} kind={kind}/>:<LegacyBookBuilder/>;
}

function BookProofReview({draft,commerce}){
 const [current,setCurrent]=useState(null),[note,setNote]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const path='drafts/'+draft.id+'/proof';
 async function load(){setCurrent(await commerce(path));}
 async function act(action){setBusy(true);setError('');try{await action();}catch(err){setError(err.message);}finally{setBusy(false);}}
 async function download(version){
  const blob=await commerce(path+'/'+version),url=URL.createObjectURL(blob);
  const link=document.createElement('a');link.href=url;link.download='Lola-Keepsake-Proof.pdf';link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 async function respond(decision){
  await commerce(path,{revision:current.revision,version:current.proof.version,decision,...(decision==='REVISION_REQUESTED'?{note}:{})});
  await load();
 }
 const proof=current?.proof;
 return <article className="shop-find-form">
  <h3>{draft.books[0]?.title||'Keepsake proof'}</h3>
  <button disabled={busy} onClick={()=>act(load)}>Check proof status</button>
  {proof?.response==='APPROVED'&&<form onSubmit={event=>{
   event.preventDefault();
   const address=Object.fromEntries(new FormData(event.currentTarget));
   address.state=address.state.trim().toUpperCase();
   act(async()=>{const result=await commerce('drafts/'+draft.id+'/checkout',address);window.location.assign(result.url);});
  }}>
   <p>Use the same US shipping address in Stripe test checkout.</p>
   <label>Recipient name<input name="name" required /></label>
   <label>Street address<input name="addr1" required /></label>
   <label>City<input name="city" required /></label>
   <label>State<input name="state" maxLength={2} required /></label>
   <label>ZIP code<input name="zip" required /></label>
   <button disabled={busy}>Open Stripe test checkout</button>
  </form>}

  {error&&<p role="alert">{error}</p>}
  {current&&!proof&&<p role="status">Lola is preparing your proof.</p>}
  {proof&&<>
   <p role="status">{proof.response==='APPROVED'?'Proof approved':proof.response==='REVISION_REQUESTED'?'Revision requested':`Proof ${proof.version} is ready`}</p>
   <button disabled={busy} onClick={()=>act(()=>download(proof.version))}>Download PDF proof</button>
   {!proof.response&&<button disabled={busy} onClick={()=>act(()=>respond('APPROVED'))}>Approve proof</button>}
   {(!proof.response||proof.response==='APPROVED')&&proof.version===1&&<form onSubmit={e=>{e.preventDefault();act(()=>respond('REVISION_REQUESTED'));}}>
     <label>Requested changes<textarea value={note} maxLength={1500} required onChange={e=>setNote(e.target.value)}/></label>
     <button disabled={busy||!note.trim()}>Request revision</button>
    </form>}
  </>}
 </article>;
}

function KeepsakePhotoSelection({kind}){
 const {collection,selected,commerce,loading}=useKeepsakesPhotos();
 const [catalog,setCatalog]=useState(null),[savedSelections,setSavedSelections]=useState([]),[choices,setChoices]=useState([]),[review,setReview]=useState(false);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[draft,setDraft]=useState(null);
 const albumProduct=kind==='ALBUM',name=albumProduct?'Premium Event Album':'Photo Book';
 const price=albumProduct?49999:14999, minimum=albumProduct?1:5, maximum=albumProduct?60:30;
 const client=collection?.audience==='CLIENT';
 const eventId=collection?.assets.find(asset=>asset.id===selected[0])?.albumId;
 const unique=new Map();
 for(const asset of collection?.assets||[]){
  if(asset.kind==='EXTRACTED_CROP'||(eventId&&asset.albumId!==eventId)||(!client&&!asset.merchandiseEligible))continue;
  const key=asset.sessionId||asset.id;
  if(!unique.has(key)||['BRANDED_STRIP','COMPOSITE'].includes(asset.kind))unique.set(key,asset);
 }
 const photos=[...unique.values()], eligible=client||!albumProduct&&catalog?.eligible;
 const variant=catalog?.variants.find(item=>item.kind===kind&&item.retailCents===price);
 useEffect(()=>{
  if(!collection)return;
  let active=true;
  Promise.all([commerce('variants'),commerce('drafts')]).then(([value,saved])=>{if(active){setCatalog(value);setSavedSelections(saved.drafts);}}).catch(err=>{if(active)setError(err.message);});
  return()=>{active=false;};
 },[collection,commerce]);
 async function save(){
  if(!variant||choices.length<minimum||choices.length>maximum)return;
  setBusy(true);setError('');
  try{
   const title=collection.albums.find(album=>album.id===eventId)?.title||name;
   const saved=await commerce('drafts',{variantId:variant.id,books:[{title,photos:choices,coverPhoto:choices[0],copies:1}]});
   setDraft(saved);setSavedSelections(items=>[saved,...items]);
  }catch(err){setError(err.message);}finally{setBusy(false);}
 }
 return <section className="shop-section">
  <Link to="/shop/collection">← Back to Keepsakes</Link>
  <h1>{review?`Review your ${name.toLowerCase()}`:`Choose photos for your ${name.toLowerCase()}`}</h1>
  <p>{new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(price/100)} before shipping</p>
  <p>Lola designs the {albumProduct?'album':'book'} and sends a proof. One revision is included.</p>
  {savedSelections.filter(item=>item.variantId===variant?.id).map(item=><BookProofReview key={item.id} draft={item} commerce={commerce}/>)}
  {error&&<p role="alert">{error}</p>}
  {loading||collection&&!catalog&&!error?<p role="status">Loading your photos…</p>:!eligible?<p>{albumProduct?'Albums are available through your client gallery.':'Find My Photos guests need at least five eligible photos.'}</p>:<>
   <p>{choices.length} selected · Choose {minimum}–{maximum} photos</p>
   <div className="shop-memory-grid">{photos.filter(photo=>!review||choices.includes(photo.id)).map((photo,index)=><article key={photo.id}>
    <GuestPhoto asset={photo} alt={`Photo ${index+1}`}/>
    {!review&&<label><input type="checkbox" checked={choices.includes(photo.id)} disabled={choices.length>=maximum&&!choices.includes(photo.id)} onChange={e=>{
     setChoices(e.target.checked?[...choices,photo.id]:choices.filter(id=>id!==photo.id));setDraft(null);
    }}/> Photo {index+1}</label>}
   </article>)}</div>
   {review?<><button onClick={()=>setReview(false)} disabled={busy}>Edit selection</button> <button className="shop-button" disabled={!variant||busy||Boolean(draft)} onClick={save}>{busy?'Saving…':'Save selection'}</button>
    {draft&&<p role="status">Selection saved. Check proof status to review your design and continue once it is approved.</p>}
    {!variant&&<p role="status">This pricing option is still being configured in staging.</p>}</>
    :<button className="shop-button" disabled={choices.length<minimum||choices.length>maximum} onClick={()=>setReview(true)}>Review selection</button>}
  </>}
 </section>;
}

function LegacyBookBuilder(){
 const [params]=useSearchParams(),requestedKind=params.get('kind');
 const {collection,selected,commerce}=useKeepsakesPhotos(),[catalog,setCatalog]=useState(null),[variantId,setVariantId]=useState(''),[books,setBooks]=useState([]),[confirmed,setConfirmed]=useState(false),[saved,setSaved]=useState(null),[drafts,setDrafts]=useState([]),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
 useEffect(()=>{let active=true;Promise.all([commerce('variants'),commerce('drafts')]).then(([c,d])=>{if(!active)return;setCatalog(c);setVariantId((c.variants.find(v=>v.kind===requestedKind&&v.retailCents===(requestedKind==='BOOK'?14999:49999))||c.variants.find(v=>v.kind===requestedKind)||c.variants[0])?.id||'');setDrafts(d.drafts);}).catch(e=>{if(active)setError(e.message);});return()=>{active=false;};},[commerce,requestedKind]);
 const variant=catalog?.variants.find(v=>v.id===variantId),assets=collection?.assets||[];
 const assetIndex=new Map(assets.map(asset=>[asset.id,asset]));
 const artworkKeys=stagingPreview ? [...new Set(books.flatMap(book=>book.photos.map(id=>{
  const albumId=assetIndex.get(id)?.albumId;
  return albumId&&`${albumId}/${book.orientation||'portrait'}`;
 }).filter(Boolean)))].sort().join(',') : '';
 const pageArtwork=usePageArtwork(artworkKeys,commerce);

 function arrange(){try{setError('');const ids=selected.filter(id=>assets.some(a=>a.id===id));const groups=variant?.kind==='ALBUM'?(ids.length&&ids.length<=60?[ids]:(()=>{throw Error('Choose 1–60 photos for this album. Reduce the selection before continuing.');})()):balancedBooks(ids);setBooks(groups.map((photos,i)=>({title:groups.length>1?`Our memories — Book ${i+1}`:'Our Lola memories',photos,coverPhoto:photos[0],copies:1,layout:'EDITORIAL',...(stagingPreview?{orientation:'portrait'}:{})})));setConfirmed(false);setSaved(null);setNotice('Photo sequence arranged. Final printed pages depend on the supported book configuration.');}catch(e){setError(e.message);}}
 function change(index,patch){setBooks(all=>all.map((b,i)=>i===index?{...b,...patch}:b));setSaved(s=>s?{...s,dirty:true}:null);setNotice('');}
 async function save(){setBusy(true);setError('');try{const result=await commerce('drafts',{...(saved?{id:saved.id,revision:saved.revision}:{}),variantId,books,multipleBooksConfirmed:books.length===1||confirmed});setSaved(result);setDrafts(all=>[result,...all.filter(d=>d.id!==result.id)]);setNotice('Your book draft is saved. Final proof and ordering become available when the supported product configuration is ready.');}catch(e){setError(e.message);}finally{setBusy(false);}}
 function resume(d){setBooks(d.books);setVariantId(d.variantId);setSaved(d);setConfirmed(d.books.length>1);setNotice('Saved draft opened.');}
 if(collection&&catalog?.audience==='GUEST'&&catalog.eligible===false)return <section className="shop-banner"><h1>Photo Books</h1><p>{stagingPreview?'Find My Image photo books need at least five eligible photos.':'A guest photo book needs more than five eligible photos in your authorized collection.'}</p><Link to="/shop/collection">Explore your other keepsakes</Link></section>;
 const total=books.reduce((sum,b)=>sum+b.copies*(variant?.retailCents||0),0);
 return <section className="shop-section shop-book-builder"><Link to="/shop/collection">← Back to Keepsakes</Link><p className="shop-kicker">THE LOLA KEEPSAKES</p><h1>Photo Books &amp; Albums</h1><p className="shop-status">Save a photo selection for Lola to design.</p><p>A beautifully designed collection of your favorite Lola Booth memories.</p>{!collection?<><div className="shop-book-examples">{[0,1].map(index=><figure key={index}><img src={keepsakesExample('photo-book',index)} width="1254" height="1254" loading="lazy" alt={index?'Open album design example':'Photo book design example'}/></figure>)}</div><p>Open your authorized photo collection to start your book.</p><a className="shop-button" href="https://staginggallery.thelolabooth.com/find-photos">Find My Photos</a></>:<><p>{catalog?.audience==='CLIENT'?'Your gallery collection · Premium event albums':'Your photo collection · Guest books use 5–20 different photos per book'}</p><Link to="/shop/memories">Choose photos ({selected.length} selected)</Link><div className="shop-book-config"><label>Book style<select aria-label="Book style" value={variantId} onChange={e=>{setVariantId(e.target.value);setBooks([]);setSaved(null);setConfirmed(false);}}>{catalog?.variants.map(v=><option value={v.id} key={v.id}>{v.label}{v.size?' · '+v.size:''}</option>)}</select></label>{variant&&<div><h2>{variant.label}</h2><p>{variant.available?'Configured price':'Price pending'}: <strong>{variant.available?money(variant.retailCents):'Checkout unavailable'}</strong></p><p>{variant.cover}{variant.size?' · '+variant.size:''}</p>{!variant.available&&<p role="status">This configuration is being prepared. Save your photo selection now; ordering and final print proof are not available yet.</p>}{variant.kind==='ALBUM'&&<p>Up to 60 selected photos. Recommended design: 20 spreads / 40 facing pages. A 60-page design uses 30 spreads. Final options depend on your chosen album.</p>}</div>}<button className="shop-button" disabled={!variant||!selected.length} onClick={arrange}>Arrange selected photos</button></div>{books.length>0&&<><h2>{books.length} {books.length===1?'book':'books'} · {selected.length} selected photographs</h2><p>Different photos and physical copies are shown separately. Review each book before saving.</p>{books.map((b,index)=><article className="shop-book-draft" key={index}><h3>Book {index+1} · {b.photos.length} different photos</h3><div className="shop-book-fields"><label>Title<input maxLength={100} value={b.title} onChange={e=>change(index,{title:e.target.value})}/></label><label>Copies<input type="number" min="1" max="100" value={b.copies} onChange={e=>change(index,{copies:Number(e.target.value)})}/></label>{stagingPreview?<label>Page format<select value={b.orientation||'portrait'} onChange={e=>change(index,{orientation:e.target.value})}><option value="portrait">4×6 portrait</option><option value="landscape">6×4 landscape</option></select></label>:<label>Layout direction<select value={b.layout} onChange={e=>change(index,{layout:e.target.value})}><option value="EDITORIAL">Editorial</option><option value="FULL_PHOTO">Full photo</option></select></label>}</div><p>Photo sequence{variant.available?' · '+money(variant.retailCents)+' per copy · '+money(variant.retailCents*b.copies)+' for this book':' · pricing available with supported ordering configuration'}</p><div className="shop-book-sequence">{b.photos.map((id,i)=>{const asset=assetIndex.get(id);const artwork=pageArtwork[`${asset?.albumId}/${b.orientation||'portrait'}`];return <div key={id}>{stagingPreview?<div style={{position:'relative',aspectRatio:(b.orientation||'portrait')==='portrait'?'2 / 3':'3 / 2',overflow:'hidden'}}>
 <GuestPhoto asset={asset} alt={`Page ${i+1}`} style={{width:'100%',height:'100%',objectFit:'cover'}}/>
 {artwork&&<img src={artwork} alt="Event page layout" style={{position:'absolute',inset:0,width:'100%',height:'100%',objectFit:'contain',pointerEvents:'none'}}/>}
 </div>:<GuestPhoto asset={asset} alt={`Book ${index+1}, photo ${i+1}`}/>}<span>Photo {i+1}</span><label><input type="radio" name={'cover-'+index} checked={b.coverPhoto===id} onChange={()=>change(index,{coverPhoto:id})}/>Cover</label><button disabled={i===0} onClick={()=>{const photos=[...b.photos];[photos[i-1],photos[i]]=[photos[i],photos[i-1]];change(index,{photos});}}>Move earlier</button>{books.length>1&&<label>Move to book<select value={index} onChange={e=>{const to=Number(e.target.value);setBooks(all=>all.map((book,n)=>n===index?{...book,photos:book.photos.filter(p=>p!==id),coverPhoto:book.coverPhoto===id?book.photos.find(p=>p!==id):book.coverPhoto}:n===to?{...book,photos:[...book.photos,id]}:book));setConfirmed(false);setSaved(s=>s?{...s,dirty:true}:null);}}>{books.map((_,n)=><option key={n} value={n}>{n+1}</option>)}</select></label>}</div>;})}</div></article>)}<p><strong>{variant.available?'Book subtotal: '+money(total):'Checkout unavailable'}</strong> · shipping and tax calculated when checkout is available.</p>{books.length>1&&<label className="shop-access-banner"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>I reviewed all {books.length} books, their photo allocations, copies and combined price.</label>}<button className="shop-button" disabled={busy||books.length>1&&!confirmed} onClick={save}>{busy?'Saving…':'Save book draft'}</button><p>Final print proof and purchase require a supported configuration and approval. This photo sequence is not a printer proof.</p></>}{drafts.length>0&&<section><h2>Your saved drafts</h2>{drafts.map(d=><button key={d.id} onClick={()=>resume(d)}>{d.books[0].title||'Untitled book'} · revision {d.revision}</button>)}</section>}</>}{error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}</section>;
}
