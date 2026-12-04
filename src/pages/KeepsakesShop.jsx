import KeepsakesEventShop from '../components/KeepsakesEventShop.jsx';
import {layoutProducts} from '../../shared/keepsakes-event-layouts.js';
import KeepsakesBulk from '../components/KeepsakesBulk.jsx';
import {ProductConfiguration,KeepsakesCart} from '../components/KeepsakesRetail.jsx';
import {PublicSiteHeader,PublicSiteFooter,publicOrigins} from '../components/PublicSiteChrome.jsx';
import KeepsakesBookBuilder from '../components/KeepsakesBookBuilder.jsx';
import {KeepsakesPhotos,useKeepsakesPhotos,GuestPhoto} from '../contexts/KeepsakesPhotos.jsx';
import {FindPhotos,CheckEmail,RedeemPhotos,Memories,TransferPhotos} from '../components/KeepsakesPhotoJourney.jsx';
import CoreKeepsakePreview from '../components/CoreKeepsakePreview.jsx';
import {photoSourceForProduct,eligibleProductPhotos,selectedProductPhoto} from '../../shared/keepsakes-photo-access.js';
import {useEffect,useState} from 'react';
import {Link,Navigate,useLocation,useNavigate,useParams} from 'react-router-dom';
import {ArrowRight,ArrowLeft,Camera,Diamond,Gift,Truck} from 'lucide-react';
import {KEEPSAKES_COLLECTIONS,KEEPSAKES_CORE_PRODUCTS,KEEPSAKES_PRODUCT_EXAMPLES} from '../../shared/keepsakes-core-catalogue.js';
import '../styles/keepsakes-shop.css';
const API=import.meta.env.VITE_API_URL||'/api';
const money=cents=>cents==null?'':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(cents/100);
export function resolveLolaPhotoUrl(value,origin=window.location.origin){
 try{const url=new URL(value.trim());const hosts=new Set(['gallery.thelolabooth.com','staginggallery.thelolabooth.com',new URL(origin).hostname]);if(url.protocol!=='https:'||url.username||url.password||!hosts.has(url.hostname)||url.port||url.hash)return null;
 const match=url.pathname.match(/^\/gallery\/(photo|p|a)\/([A-Za-z0-9_-]{20,200})\/?$/);if(!match)return null;return `/gallery/${match[1]}/${match[2]}`;}catch{return null;}
}
const WEBSITE=publicOrigins.website;
const GALLERY=publicOrigins.gallery;
const websiteLink=path=>`${WEBSITE}/${path}`;
export function Header({compact=false}){const {collection}=useKeepsakesPhotos();return <>{!compact&&<PublicSiteHeader hideGallery/>}<div className="shop-header shop-keepsake-nav"><Link className="shop-wordmark" to="/shop">The Lola Keepsakes</Link><nav aria-label="Keepsakes navigation"><Link to="/shop/collection">Shop Keepsakes</Link><a href={GALLERY+'/find-photos'}>Find My Photos</a><Link to="/shop/how-it-works">How It Works</Link><Link to="/shop/cart">{compact?'Digital cart':'Cart'}</Link>{collection?.audience==='CLIENT'&&<Link to="/shop/bulk">Client bulk orders</Link>}</nav></div></>;}
export const Footer=PublicSiteFooter;
const digitalDescriptions={
 'edited-strip':'Your booth strip, professionally edited.',
 'edited-photo':'A polished edit without event artwork.',
 'edited-package':'The branded strip and unbranded edit.',
};
function ProductCard({product,compact=false}){
 const {collection,selected}=useKeepsakesPhotos(),[back,setBack]=useState(false);
 const source=photoSourceForProduct(product,collection?.assets||[],selected[0]);
 return <article className="shop-product"><Link to={`/shop/products/${product.key}`} className="shop-product-image">{selected.length?((source.asset||product.collection==='digital')?<CoreKeepsakePreview product={product} asset={source.asset||source.reference} strip={source.strip} second={product.key==='photo-book'?collection?.assets.find(a=>a.id===selected[1]):null} back={back}/>:<div className="shop-preview-missing">{source.reason}</div>):<CoreKeepsakePreview product={product} illustrative/>}</Link>{product.key==='postcard'&&source.asset&&<button className="shop-flip" onClick={()=>setBack(!back)}>{back?'View front':'View back'}</button>}<div><h3><Link to={`/shop/products/${product.key}`}>{product.title}</Link></h3><p>{(compact&&digitalDescriptions[product.key])||product.description}</p>{['premium-acrylic','photo-book','metal-print'].includes(product.key)&&<span className="shop-status">Coming soon</span>}{product.key==='photo-book'?(product.startingCents!=null?<strong>Starting at {money(product.startingCents)}</strong>:<span>Book configurations being prepared</span>):product.retailCents!=null&&<strong>{money(product.retailCents)}</strong>}<Link className="shop-button shop-button-dark" to={`/shop/products/${product.key}`}>View details <ArrowRight size={16}/></Link></div></article>;
}
function SelectedPhoto(){const {collection,selected}=useKeepsakesPhotos();const asset=collection?.assets.find(a=>a.id===selected[0]);return asset?<div className="shop-selected-photo"><GuestPhoto asset={asset} alt="Your selected photo"/><div><h2>Your Selected Photo</h2><p>Every keepsake begins with your Lola Booth memory.</p>{collection.assets.length>1&&<Link to="/shop/memories">Change photo</Link>}</div></div>:<Link className="shop-button" to="/shop/find-photos">Find My Photos <ArrowRight size={17}/></Link>;}
function Home(){return <><section className="shop-hero"><div><p className="shop-kicker">THE LOLA KEEPSAKES</p><h1>Turn Your<br/><em>Lola Booth Moments</em><br/>into Lasting Keepsakes</h1><p>Personalized photo products crafted from your Lola Booth event photographs — for you, your guests and the moments you never want to forget.</p><div className="shop-actions"><Link className="shop-button" to="/shop/find-photos">Find My Photos <ArrowRight size={18}/></Link><Link className="shop-text-link" to="/shop/collection">Shop Keepsakes</Link></div></div><img className="shop-hero-photo" src="/assets/keepsakes/approved/hero.webp" alt="Approved Lola Keepsakes collection: framed photo, acrylic display, photo strip, keychain, postcard and album"/></section><section className="shop-benefits" aria-label="The Lola Keepsakes experience">{[[Camera,'Your Photo, Our Craft','Made from your Lola Booth photographs'],[Diamond,'Premium Quality','Beautiful, lasting keepsakes'],[Truck,'Convenient Delivery','Shipped to you or mailed to loved ones'],[Gift,'For Guests & Event Clients','Shop individually or plan an event order']].map(([Icon,title,text])=><div key={title}><Icon aria-hidden="true"/><span><strong>{title}</strong><small>{text}</small></span></div>)}</section><section className="shop-section"><div className="shop-section-heading"><span/> <h2>Explore the Collection</h2><span/></div><div className="shop-collections">{KEEPSAKES_COLLECTIONS.map(c=><Link key={c.id} to={`/shop/collection?collection=${c.id}`} className={`shop-collection shop-collection-${c.id}`}><CoreKeepsakePreview product={KEEPSAKES_CORE_PRODUCTS.find(p=>p.key===({digital:'edited-package',everyday:'framed-photo',signature:'premium-acrylic'}[c.id]))} illustrative/><div><h3>{c.title}</h3><p>{c.description}</p><span>Explore {c.title.split(' ')[0]} <ArrowRight size={16}/></span></div></Link>)}</div></section><section className="shop-section"><div className="shop-section-heading"><span/><h2>The Complete Keepsake Collection</h2><span/></div><div className="shop-product-strip">{KEEPSAKES_CORE_PRODUCTS.map(p=><Link key={p.key} to={`/shop/products/${p.key}`}><CoreKeepsakePreview product={p} illustrative/><span>{p.title}</span></Link>)}</div></section></>;}
function Collection({products,error,eventLive}) {
 const {collection}=useKeepsakesPhotos();
 const location=useLocation();
 const selection=new URLSearchParams(location.search).get('collection');
 const staging=window.location.hostname.startsWith('staging');
 const eligibleBooks=!collection||collection.audience==='CLIENT'||(staging
  ? collection.findMyImage&&new Set(collection.assets.filter(asset=>asset.merchandiseEligible&&asset.kind!=='EXTRACTED_CROP').map(asset=>asset.sessionId||asset.id)).size>=5
  : collection.assets.filter(asset=>asset.merchandiseEligible).length>5);
 const book=products.find(product=>product.key==='photo-book');
 const redesigned=(staging||eventLive)&&Boolean(collection);
 const groups=redesigned?['everyday','signature','digital'].map(id=>KEEPSAKES_COLLECTIONS.find(group=>group.id===id)):KEEPSAKES_COLLECTIONS;
 return <KeepsakesEventShop products={products} enabled={staging||eventLive} testMode={staging}>{(eventCard, openCart, cartCount, samplesLoading)=><div className={redesigned?'event-store':undefined}>
  <section className={redesigned?'event-store-intro':'shop-banner'}>
   <div><h1>{redesigned?'Make it a keepsake.':'Our Keepsake Collections'}</h1>
   <p>{redesigned?'Choose a product for your selected photo.':'Digital favorites, everyday gifts and signature pieces. Each made from your Lola Booth photographs.'}</p></div>
   <SelectedPhoto/>
  </section>
  <div className={redesigned?'event-store-toolbar':undefined}>
   <nav className="shop-filter" aria-label="Product collections">
    <Link aria-current={!selection?'page':undefined} to="/shop/collection">All Keepsakes</Link>
    {groups.map(group=><Link key={group.id} aria-current={selection===group.id?'page':undefined}
     to={`/shop/collection?collection=${group.id}`}>{group.title}</Link>)}
   </nav>
   {redesigned&&<button type="button" className="event-store-button" onClick={openCart}>Preview cart ({cartCount})</button>}
  </div>
  {error&&<p className="shop-status" role="status">Current pricing is unavailable.</p>}
  {groups.filter(group=>!selection||group.id===selection).map(group=>{
   const cards=products.filter(product=>product.collection===group.id&&(product.key!=='photo-book'||!staging&&eligibleBooks))
    .map(product=>eventCard(product)||((!redesigned||product.collection==='digital'||product.key==='photo-book')
     ? <ProductCard key={product.key} product={product} compact={redesigned}/> : null)).filter(Boolean);
   if(!cards.length)return null;
   return <section key={group.id} className="shop-section">
    <div className="shop-section-heading"><span/><h2>{group.title}</h2><span/></div>
    <div className="shop-products">{cards}</div>
   </section>;
  })}
  {redesigned&&samplesLoading&&selection!=='digital'&&<p role="status">Loading keepsakes for your photos…</p>}
  {redesigned&&!samplesLoading&&selection!=='digital'&&!products.some(product=>(!selection||product.collection===selection)&&eventCard(product))&&
   <p role="status">No products in this collection are available for your selected photos.</p>}
  {staging&&!selection&&book&&eligibleBooks&&<section className="shop-section">
   <div className="shop-section-heading"><span/><h2>Photo Books &amp; Albums</h2><span/></div>
   <div className="shop-products">
     <article className="shop-product"><h3>Photo Book</h3><p>A hardcover collection of favorite moments. Lola designs the pages and sends a proof.</p><p>$149.99 before shipping</p><Link to="/shop/products/photo-book?kind=BOOK">Create a photo book</Link></article>
     {collection?.audience==='CLIENT'&&<article className="shop-product"><h3>Premium Event Album</h3><p>A layflat album for the whole event. Lola designs the spreads and sends a proof.</p><p>$499.99 before shipping</p><Link to="/shop/products/photo-book?kind=ALBUM">Start an album</Link></article>}
   </div>
  </section>}
 </div>}</KeepsakesEventShop>;
}
function Product({products,eventLive}){
 const location=useLocation(),[preview,setPreview]=useState({});
 const {productKey}=useParams(),{collection,selected,setSelected,cart}=useKeepsakesPhotos(),[photoChoice,setPhotoChoice]=useState(null),[picker,setPicker]=useState(false),[back,setBack]=useState(false),[exampleIndex,setExampleIndex]=useState(0);
 useEffect(()=>{setPhotoChoice(null);setPicker(false);setBack(false);setExampleIndex(0);},[productKey,location.search]);
 const p=products.find(p=>p.key===productKey);if(!p)return <section className="shop-banner"><h1>That keepsake is unavailable</h1><Link to="/shop/collection">Explore the collection</Link></section>;
 if(collection&&(eventLive||window.location.hostname.startsWith("staging"))&&Object.hasOwn(layoutProducts,p.key))return <Navigate replace to="/shop/collection"/>;
 const editing=cart.find(i=>i.id===new URLSearchParams(location.search).get('cartItem')&&i.productKey===p.key);
 const candidates=eligibleProductPhotos(p,collection?.assets||[]),chosen=photoChoice?.productKey===p.key?photoChoice.id:editing?.assetIds[0]||selectedProductPhoto(p,collection?.assets||[],selected[0]);
 const source=photoSourceForProduct(p,collection?.assets||[],chosen);
 return <section className="shop-detail"><Link className="shop-back" to="/shop/collection"><ArrowLeft size={17}/> Back to Keepsakes</Link><div>{source.asset||selected.length||editing?((source.asset||p.collection==='digital')?<CoreKeepsakePreview product={p} asset={source.asset||source.reference} strip={source.strip} variant={preview.variant} crop={preview.crop} second={p.key==='photo-book'?collection?.assets.find(a=>a.id===selected[1]):null} back={back}/>:<div className="shop-preview-missing">{source.reason}</div>):<CoreKeepsakePreview product={p} illustrative exampleIndex={exampleIndex}/>}{!selected.length&&!editing&&KEEPSAKES_PRODUCT_EXAMPLES[p.key]?.length>1&&<button className="shop-button shop-button-dark" onClick={()=>setExampleIndex(i=>i+1)}>View another photo</button>}{p.key==='postcard'&&source.asset&&<button className="shop-button shop-button-dark" onClick={()=>setBack(!back)}>{back?'View front':'View approved back'}</button>}</div><div><p className="shop-kicker">THE LOLA KEEPSAKES</p><h1>{p.title}</h1><p>{p.description}</p>{p.retailCents!=null&&<strong className="shop-price">{money(p.retailCents)}</strong>}<p className="shop-product-note">{source.asset?(p.collection==='digital'?'Your selected source is shown separately. Your finished edit will be delivered after purchase.':'A product visualization featuring your selected photo. Review your final print layout before payment.'):'Choose your own Lola Booth photo to personalize this keepsake.'}</p>{p.source==='MULTI_PHOTO'&&selected.length<2&&<p className="shop-status">Choose more photos from your collection to begin an album.</p>}{!collection?<Link className="shop-button" to="/shop/find-photos">Find My Photos <ArrowRight size={18}/></Link>:candidates.length>1?<button className="shop-button" onClick={()=>setPicker(!picker)}>{source.asset?'Change Photo':'Choose Photo'}</button>:!source.asset&&<p role="status">{source.reason}</p>}{picker&&<div className="shop-photo-picker" role="group" aria-label="Choose an authorized photo">{candidates.map(a=><button key={a.id} type="button" aria-label={a.label} aria-pressed={chosen===a.id} onClick={()=>{setPhotoChoice({productKey:p.key,id:a.id});setSelected([a.id,...selected.filter(id=>id!==a.id)]);setPicker(false);}}><GuestPhoto asset={a} alt={a.label}/><span>{a.label}</span></button>)}</div>}{!source.asset&&selected.length>0&&<p role="status" className="shop-status">{source.reason}</p>}<ProductConfiguration product={p} selectedId={chosen} onPreviewChange={setPreview}/><Link className="shop-text-link" to="/shop/event-clients">Planning an event? Ask about Keepsakes</Link></div></section>;
}
function Information({event=false}){return <section className="shop-banner shop-information"><p className="shop-kicker">THE LOLA KEEPSAKES</p><h1>{event?'Keepsakes for Your Event':'Your Photos. Beautifully Kept.'}</h1>{event?<><p>Plan personalized guest gifts, premium albums and keepsake experiences for your celebration or business event.</p><p>Products, quantities, artwork, staffing and production timing are tailored to your event. A display stand, sharing station and live production station can be quoted separately.</p><a className="shop-button" href={websiteLink('availability.html')}>Request an Event Quote <ArrowRight size={18}/></a></>:<><ol><li><h2>Find your photos</h2><p>Open your secure Lola Booth photo link.</p></li><li><h2>Choose a keepsake</h2><p>Explore Digital, Everyday and Signature collections.</p></li><li><h2>Make it yours</h2><p>Choose supported photos, options and quantities, then review your order.</p></li><li><h2>Enjoy your memories</h2><p>Receive edited digital files, physical keepsakes or postcards mailed to your recipients.</p></li></ol><Link className="shop-button" to="/shop/find-photos">Find My Photos <ArrowRight size={18}/></Link></>}</section>;}
function GalleryRedirect(){useEffect(()=>{window.location.replace(GALLERY+'/find-photos');},[]);return <p>Opening Find My Photos…</p>;}
function ShopContent(){const {collection}=useKeepsakesPhotos();const location=useLocation();const [products,setProducts]=useState(KEEPSAKES_CORE_PRODUCTS),[error,setError]=useState(false),[settings,setSettings]=useState(null),[eventLive,setEventLive]=useState(false);useEffect(()=>{const abort=new AbortController();fetch(`${API}/keepsakes/catalogue`,{signal:abort.signal,cache:'no-store'}).then(async response=>{if(!response.ok)throw Error('Catalogue unavailable');const value=await response.json();if(!Array.isArray(value.products)||value.products.length!==12)throw Error('Invalid catalogue');setSettings(value.branding||null);setEventLive(value.eventKeepsakesLive===true);setProducts(KEEPSAKES_CORE_PRODUCTS.map(p=>({...p,...value.products.find(row=>row.key===p.key),title:p.title,description:p.description})));}).catch(e=>{if(e.name!=='AbortError')setError(true);});return()=>abort.abort();},[]);useEffect(()=>{const old=document.title;document.title='The Lola Keepsakes | Good people. Better photos.';window.scrollTo(0,0);return()=>{document.title=old;};},[location.pathname]);const page=location.pathname;return <div className="lola-shop"><Header compact={page==='/shop/collection'&&Boolean(collection)&&(eventLive||window.location.hostname.startsWith('staging'))}/><main id="main">{page==='/shop'||page==='/shop/'?<Home/>:page==='/shop/find-photos'?(window.location.hostname==='stagingshop.thelolabooth.com'?<GalleryRedirect/>:<FindPhotos/>):page==='/shop/transfer'?<TransferPhotos/>:page==='/shop/check-email'?<CheckEmail/>:page==='/shop/access'?<RedeemPhotos/>:page==='/shop/memories'?<Memories/>:page==='/shop/products/photo-book'?<KeepsakesBookBuilder/>:page.startsWith('/shop/products/')?<Product products={products} eventLive={eventLive}/>:page==='/shop/bulk'?<KeepsakesBulk products={products}/>:['/shop/cart','/shop/review'].includes(page)?<KeepsakesCart products={products}/>:page==='/shop/collection'?<Collection products={products} error={error} eventLive={eventLive}/>:<Information event={page==='/shop/event-clients'}/>}</main><Footer settings={settings}/></div>;}

export default function KeepsakesShop(){return <KeepsakesPhotos><ShopContent/></KeepsakesPhotos>;}
