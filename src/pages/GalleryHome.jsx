import {GalleryPhoneAccess} from '../components/GalleryPhoneAccess.jsx';
import {PublicSiteFooter} from '../components/PublicSiteChrome.jsx';
import {Link,useLocation} from 'react-router-dom';
import {useEffect,useState} from 'react';
import {KeepsakesPhotos,useKeepsakesPhotos} from '../contexts/KeepsakesPhotos.jsx';
import {FindPhotos,CheckEmail,RedeemPhotos,Memories,TransferPhotos} from '../components/KeepsakesPhotoJourney.jsx';
import {lolaOrigins} from '../../shared/keepsakes-host.js';
import '../styles/keepsakes-shop.css';
const origins=lolaOrigins(import.meta.env.VITE_APP_ENV);
function GalleryContent(){const {pathname}=useLocation();useEffect(()=>{const old=document.title;document.title='Your Photos | The Lola Booth Gallery';return()=>{document.title=old;};},[]);const {handoff}=useKeepsakesPhotos(),[error,setError]=useState(''),[busy,setBusy]=useState(false);async function shop(selection,kind){if(busy)return;setBusy(true);try{const data=await handoff('SHOP',selection);window.location.assign(origins.shop+'/shop/transfer#code='+encodeURIComponent(data.code)+(kind?'&kind='+encodeURIComponent(kind):''));}catch(e){setError(e.message);setBusy(false);}}
return <div className="lola-shop lola-gallery-shell"><header className="lola-gallery-masthead">
 <Link className="lola-gallery-wordmark" to="/" aria-label="The Lola Booth gallery">THE LOLA BOOTH</Link>
 <nav aria-label="Gallery navigation"><Link to="/">Gallery</Link><a href={origins.shop+'/shop'}>Shop</a></nav>
 </header><main>{error&&<p role="alert">{error}</p>}{['/photos/phone-access','/photos/verify-email'].includes(pathname)?<GalleryPhoneAccess verify={pathname==='/photos/verify-email'}/>:pathname==='/find-photos'?<FindPhotos journeyBase="/photos"/>:pathname==='/photos/check-email'?<CheckEmail journeyBase="/photos"/>:pathname==='/photos/access'?<RedeemPhotos journeyBase="/photos"/>:pathname==='/photos/memories'?<Memories journeyBase="/photos" onShop={shop}/>:pathname==='/photos/transfer'?<TransferPhotos target="GALLERY" destination="/photos/memories"/>:<><section className="shop-banner"><p className="shop-kicker">THE LOLA BOOTH GALLERY</p><h1>Your moments, beautifully kept.</h1><p>Find your photographs or open your event gallery.</p></section><section className="shop-section shop-collections"><article className="shop-find-form"><h2>Find My Photos</h2><p>Find photographs shared with you from Lola Booth events.</p><Link className="shop-button" to="/find-photos">Find My Photos</Link></article><article className="shop-find-form"><h2>Find My Gallery</h2><p>Access your complete event gallery using your gallery link or authorized access details.</p><Link className="shop-button" to="/gallery">Find My Gallery</Link></article></section></>}</main><PublicSiteFooter/></div>;}
export default function GalleryHome(){return <KeepsakesPhotos><GalleryContent/></KeepsakesPhotos>;}
