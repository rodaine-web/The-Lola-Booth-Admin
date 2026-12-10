import {useLocation,useNavigate} from 'react-router-dom';
import { useEffect, useRef, useState } from 'react';
import { GuestPhoto, useKeepsakesPhotos } from '../contexts/KeepsakesPhotos.jsx';
import KeepsakesSamplePostcard from './KeepsakesSamplePostcard.jsx';
import './keepsakes-event-shop.css';

const label = option => option.label || (
  (option.orientation === 'portrait' ? 'Portrait · 6×4' : option.orientation === 'landscape' ? 'Landscape · 4×6' : 'Square') +
  ` · ${option.count} photo${option.count === 1 ? '' : 's'}`);

function usePreview(path, body, request) {
  const [result, setResult] = useState(null);
  const key = body ? JSON.stringify(body) : '';
  useEffect(() => {
    if (!path) return;
    let active = true;
    let url;
    request(path, key ? JSON.parse(key) : undefined).then(value => {
      url = value;
      if (active) setResult({ path, key, url });
      else URL.revokeObjectURL(url);
    }).catch(error => { if (active) setResult({ path, key, error: error.message }); });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [path, key, request]);
  return result?.path === path && result.key === key ? result : null;
}

const sourceKey = asset => asset.sessionId || asset.id;
const orientationLabel = value => value.charAt(0).toUpperCase() + value.slice(1);

function ProductSampleImage({ product, option, retailImage }) {
  const image=usePreview(option?`event-samples/${option.id}/image`:'',null,retailImage);
  return image?.url?<img className="event-sample-image" src={image.url} alt={`${product.title} product example`}/>:
    <p className="event-keepsake-body" role={image?.error?'alert':'status'}>{image?.error||'Loading product example…'}</p>;
}

const descriptions = {
  postcard: 'Send a little hello to your loved ones.',
  keychain: 'A favorite moment to carry.',
  magnet: 'A little memory to enjoy every day.',
  'jacketed-print': 'Presented in a folding photo jacket.',
  'framed-photo': 'Ready to display.',
  'acrylic-display': 'Set between clear acrylic panels.',
  'metal-print': 'Printed on metal with a luminous finish.',
  'premium-acrylic': 'A fine-art glossy print behind 1-inch-thick clear acrylic.',
};
const price = cents => new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(cents/100);

function ProductOptions({ product, options, preferredOrientation, retailImage, start, browseOnly }) {
  const count=Math.max(...options.map(option=>option.count));
  const matching=options.filter(option=>option.count===count);
  const choice=matching.find(option=>option.orientation===preferredOrientation)||matching[0];
  return <article className="shop-product event-keepsake-card">
    <div className="event-keepsake-visual"><ProductSampleImage product={product} option={choice} retailImage={retailImage}/></div>
    <div className="event-keepsake-body">
      <h3>{product.title}</h3>
      <p>{descriptions[product.key]||product.description}</p>
      <div className="event-card-action">
        {product.retailCents!=null&&<strong>{price(product.retailCents)}</strong>}
        <button className="event-store-button" type="button" onClick={()=>start(product.key,choice)}> {browseOnly?'Preview':'Personalize'} <span aria-hidden="true">↗</span></button>
      </div>
      {browseOnly&&<p>Available to preview. Ordering opens soon.</p>}
    </div>
  </article>;
}
export default function KeepsakesEventShop({ products, children, enabled = true, testMode = true }) {
  const { collection, retail, retailImage, selected, cart:paymentCart, setCart:setPaymentCart } = useKeepsakesPhotos();
  const navigate=useNavigate();
  const location=useLocation();
  const requestedKeepsake=new URLSearchParams(location.search).get('keepsake');
  const openedKeepsake=useRef(null);
  const [catalogue, setCatalogue] = useState(null);
  const [chosen, setChosen] = useState(null);
  const [sourceChoice,setSourceChoice] = useState(null);
  const [photoIds, setPhotos] = useState([]);
  const [cart, setCart] = useState([]);
  const [checkout, setCheckout] = useState(null);
  const [saving,setSaving]=useState(false);
  const [saveError,setSaveError]=useState('');
  const checkoutAttempt=useRef(null);
  const [editingBack,setEditingBack]=useState(false);
  const [cartOpen,setCartOpen]=useState(false);
  const configuration = useRef(null);
  useEffect(()=>{
    const dialog=configuration.current;
    if(dialog&&!dialog.open&&(chosen||cartOpen))dialog.showModal();
  },[chosen,cartOpen]);

  useEffect(() => {
    if (!collection || !enabled) return;
    let active = true;
    retail('event-samples').then(result => { if(active) setCatalogue({ collection, options: result.options }); })
      .catch(() => { if(active) setCatalogue({ collection, options: [] }); });
    return () => { active = false; };
  }, [collection, retail, enabled]);

  const catalogOptions = enabled && catalogue?.collection === collection ? catalogue.options : [];
  const eligible = new Set(catalogOptions.flatMap(option => option.photoIds));
  const assets = collection?.assets || [];
  const sourceGroups = new Map();
  for (const asset of assets.filter(item => eligible.has(item.id))) {
    const key = sourceKey(asset);
    if (!sourceGroups.has(key)) sourceGroups.set(key,[]);
    sourceGroups.get(key).push(asset.id);
  }
  const selectedAsset = assets.find(asset => asset.id === selected[0]);
  const preferred = selectedAsset && sourceGroups.has(sourceKey(selectedAsset)) ? sourceKey(selectedAsset) : sourceGroups.keys().next().value;
  const source = sourceChoice?.collection === collection && sourceGroups.has(sourceChoice.key) ? sourceChoice.key : preferred;
  const sourceIds = new Set(sourceGroups.get(source) || []);
  const reference = sourceIds.has(selectedAsset?.id) ? selectedAsset : assets.find(asset => sourceIds.has(asset.id));
  const preferredOrientation = reference?.width > 0 && reference?.height > 0 && reference.width !== reference.height
    ? (reference.width > reference.height ? 'landscape' : 'portrait') : null;

  const options = catalogOptions.map(option => ({...option, photoIds:option.photoIds.filter(id => sourceIds.has(id))}))
    .filter(option => option.photoIds.length > 0 && option.count <= option.photoIds.length);
  const available = products.filter(product => options.some(option => option.products.includes(product.key)));
  const product = available.find(item => item.key === chosen?.productKey);
  const option = options.find(item => item.id === chosen?.layoutId && item.products.includes(product?.key));
  const selections = option ? photoIds.filter(id => option.photoIds.includes(id)) : [];
  const variants=options.filter(item=>item.albumId===option?.albumId&&item.products.includes(product?.key));
  const counts=[...new Set(variants.map(item=>item.count))].sort((a,b)=>b-a);
  const matching=variants.filter(item=>item.count===option?.count);
  const orientations=[...new Set(matching.map(item=>item.orientation))];
  const designs=matching.filter(item=>item.orientation===option?.orientation);
  const backSample=product?.key==='postcard'?variants[0]:null;
  function changeOption(next){
    setChosen({productKey:product.key,layoutId:next.id});
    setPhotos(current=>next.photoIds.length===next.count?next.photoIds:current.filter(id=>next.photoIds.includes(id)).slice(0,next.count));
  }
  function start(productKey, next) {
    setChosen({ productKey, layoutId: next.id });
    const eligibleSelected = selected.filter(id => next.photoIds.includes(id)).slice(0,next.count);
    setPhotos(next.count && next.photoIds.length === next.count ? next.photoIds : eligibleSelected);
    setCheckout(false);
    setEditingBack(false);
  }
  useEffect(() => {
    if (!requestedKeepsake || openedKeepsake.current === location.key) return;
    const matches = options.filter(item => item.count > 0 && item.products.includes(requestedKeepsake));
    if (!available.some(item => item.key === requestedKeepsake) || !matches.length) return;
    const best = matches.sort((a,b) => b.count-a.count)[0];
    openedKeepsake.current = location.key;
    start(requestedKeepsake,best);
  },[requestedKeepsake,location.key,options,available]);
  function add(postcard) {
    if (!option || !product || !option.count || selections.length !== option.count || (product.key==='postcard'&&!postcard)) return;
    const item = { product, option, photos: selections, postcard, id: crypto.randomUUID(), collection };
    setCart(items => [...items, item]);
    setChosen(null);
    setCartOpen(true);
  }

  const items = cart.filter(item => item.collection === collection);
  function openPaymentCart(){
    setSaveError('');
    if(paymentCart.some(row=>!row.eventDesign&&products.find(product=>product.productId===row.productId)?.route!=='DIGITAL_EDIT')){
      setSaveError('Remove standard physical products before checking out event-designed keepsakes. Digital edits can stay in this cart.');
      return;
    }
    const rows=[];
    for(const {id,product,option,photos,postcard} of items){
      const variants=product.variants||[];
      const variant=variants.find(row=>row.orientation?.toLowerCase()===option.orientation)
        ||variants.find(row=>!row.orientation)
        ||(product.key==='postcard'||option.orientation==='square'?variants[0]:null);
      if(!(product.available||product.eventAvailable)||!variant){
        setSaveError(`${product.title} is available to preview. Ordering for this design is still being configured.`);
        return;
      }
      rows.push({id,productKey:product.key,productId:product.productId,variantId:variant.id,variantSnapshot:variant,
        assetIds:photos,quantity:1,priceSnapshot:product.retailCents,eventDesign:{id:option.id,revision:option.revision},
        eventLabel:label(option),recipients:postcard?.recipients.map(address=>({...address,message:postcard.design.message,
          messageFont:postcard.design.messageFont,messageColor:postcard.design.messageColor}))||[],
        returnAddress:postcard?.returnAddress,postcardArtworkColor:postcard?.design.postcardArtworkColor});
    }
    setPaymentCart([...paymentCart.filter(row=>!rows.some(item=>item.id===row.id)),...rows]);
    navigate('/shop/cart');
  }
  async function saveTestOrder(){
    if(saving||!items.length)return;
    const itemIds=items.map(item=>item.id).join(',');
    if(checkoutAttempt.current?.itemIds!==itemIds)checkoutAttempt.current={itemIds,requestId:crypto.randomUUID()};
    setSaving(true);setSaveError('');
    try{
      const receipt=await retail('event-test-orders',{
        requestId:checkoutAttempt.current.requestId,
        items:items.map(item=>({sampleId:item.option.id,revision:item.option.revision,captureIds:item.photos,postcard:item.postcard})),
      });
      setCheckout(receipt);
      setCart(rows=>rows.filter(row=>!items.some(item=>item.id===row.id)));
    }catch(error){setSaveError(error.message);}
    finally{setSaving(false);}
  }

  return <>
    {sourceGroups.size > 1 && <div className="shop-section event-keepsake-heading"><label>Photo session <select value={source} onChange={event => {
        setSourceChoice({collection,key:event.target.value});
        setChosen(null);
      }}>
        {[...sourceGroups.entries()].map(([key,ids],index) => <option key={key} value={key}>
          Session {index+1} · {ids.length} photo{ids.length===1?'':'s'}
        </option>)}
      </select></label></div>}
    {children(item => {
      const matching = options.filter(option => option.products.includes(item.key));
      return matching.length ? <ProductOptions key={source + ':' + reference?.id + ':' + item.key} product={item}
        browseOnly={!testMode&&item.route==='WHCC'&&!item.eventAvailable}
        preferredOrientation={preferredOrientation} options={matching} retailImage={retailImage} start={start}/> : null;
    },()=>{setCheckout(false);setCartOpen(true);},items.reduce((sum,item)=>sum+(item.postcard?.recipients.length||1),0),enabled&&Boolean(collection)&&catalogue?.collection!==collection)}
    {(product&&option||cartOpen)&&<dialog ref={configuration} className="event-store-dialog" aria-labelledby="event-dialog-title"
      onClose={()=>{setChosen(null);setCartOpen(false);}}>
      <header><h2 id="event-dialog-title">{product?.title||'Preview cart'}</h2>
       <form method="dialog"><button className="event-store-button" aria-label="Close dialog">×</button></form>
      </header>
    {product && option && <div className="event-store-editor">
      <figure className="event-store-front">
        <div className={product.key==='postcard'?'event-postcard-sheet':undefined}>
         <ProductSampleImage product={product} option={option} retailImage={retailImage}/>
        </div>
        <figcaption>{product.key==='postcard'?'Postcard front example':'Product example'}</figcaption>
      </figure>
      <section className="event-store-editor-controls">
      <h3>{editingBack?'Customize your postcard':'Choose your options'}</h3>
      <p className="event-keepsake-format">{label(option)}</p>
      {counts.length>1&&!editingBack&&<label>Photos <select value={option.count} onChange={event=>{
        const candidates=variants.filter(item=>item.count===Number(event.target.value));
        changeOption(candidates.find(item=>item.orientation===option.orientation)||candidates[0]);
      }}>{counts.map(count=><option key={count} value={count}>{count} photo{count===1?'':'s'}</option>)}</select></label>}
      {orientations.length>1&&<label>{product.key==='postcard'?'Front orientation':'Orientation'} <select value={option.orientation}
        onChange={event=>changeOption(matching.find(item=>item.orientation===event.target.value))}>
        {orientations.map(value=><option value={value} key={value}>{orientationLabel(value)}</option>)}
      </select></label>}
      {designs.length>1&&<label>Design <select value={option.id} onChange={event=>changeOption(designs.find(item=>item.id===event.target.value))}>
       {designs.map((item,index)=><option key={item.id} value={item.id}>{item.label||`Design ${index+1}`}</option>)}
      </select></label>}
      {!editingBack&&<p>{option.photoIds.length===option.count?'Your selected photos will be used for this item.':
       `Choose ${option.count===1?'a photo':option.count+' photos in the order you want them placed'}.`}</p>}
      {!editingBack&&option.photoIds.length>option.count&&<div className="shop-photo-picker">
        {option.count > 0 && option.photoIds.map((id, index) => {
          const asset = collection.assets.find(item => item.id === id);
          const position = selections.indexOf(id);
          return <button type="button" key={id} aria-pressed={position >= 0}
            onClick={() => setPhotos(current => current.includes(id) ? current.filter(item => item !== id)
              : option.count === 1 ? [id] : current.length < option.count ? [...current, id] : current)}>
            <GuestPhoto asset={asset} alt={`Photo ${index + 1}`}/>
            <span>Photo {index + 1}{position >= 0 ? ` · Choice ${position + 1}` : ''}</span>
          </button>;
        })}
      </div>}
      {!testMode&&product.route==='WHCC'&&!product.eventAvailable?<p>Ordering opens soon.</p>:
       product.key==='postcard'&&editingBack?<KeepsakesSamplePostcard key={option.albumId} sampleId={backSample.id}
       retailImage={retailImage} onBack={()=>setEditingBack(false)} onAdd={add}/>:
       <button type="button" className="shop-button" disabled={selections.length!==option.count}
        onClick={()=>product.key==='postcard'?setEditingBack(true):add()}>
        {product.key==='postcard'?'Design postcard back':'Add to preview cart'}
       </button>}
    </section></div>}
    {cartOpen && <section className="event-store-cart" aria-label="Preview cart">
      {!items.length&&!checkout&&<p>Your preview cart is empty.</p>}
      {items.map(item => <article key={item.id} className="shop-configure">
        <h4>{item.product.title} · {label(item.option)}</h4>
        <div className="event-keepsake-proof">
         <figure><ProductSampleImage product={item.product} option={item.option} retailImage={retailImage}/><figcaption>Product example</figcaption></figure>
         {item.photos.map((id,index)=><figure key={id}><GuestPhoto asset={collection.assets.find(asset=>asset.id===id)} alt={`Photo to print ${index+1}`}/></figure>)}
        </div>
        {item.postcard&&<p>{item.postcard.recipients.length} postcard{item.postcard.recipients.length===1?'':'s'} · sender and recipient addresses entered.</p>}
        <button type="button" disabled={saving} onClick={() => setCart(rows => rows.filter(row => row.id !== item.id))}>Remove</button>
      </article>)}
      {saveError&&<p role="alert">{saveError}</p>}
      {items.length>0&&<button type="button" className="shop-button" disabled={saving} onClick={openPaymentCart}>{testMode?'Continue to test payment':'Continue to checkout'}</button>}
      {testMode&&items.length > 0 && <button type="button" className="shop-button" disabled={saving} onClick={saveTestOrder}>
        {saving?'Saving test order…':'Save staging test order'}
      </button>}
      {checkout && <p role="status">Test order saved. Reference {checkout.id}. No payment collected.</p>}
    </section>}
    </dialog>}
  </>;
}
