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

function ProductOptions({ product, options, preferredOrientation, retailImage, start }) {
  const [format, setFormat] = useState({});
  const counts = [...new Set(options.map(option => option.count).filter(Boolean))].sort((a,b) => b-a);
  const count = counts.includes(format.count) ? format.count : counts[0] || 0;
  const matching = options.filter(option => option.count === count);
  const orientations = [...new Set(matching.map(option => option.orientation))];
  const orientation = [format.orientation, preferredOrientation].find(value => orientations.includes(value)) || orientations[0];
  const designs = matching.filter(option => option.orientation === orientation);
  const choice = designs.find(option => option.id === format.design) || designs[0];
  if (!choice) return null;
  return <article className="shop-product event-keepsake-card">
    <div className="event-keepsake-visual"><ProductSampleImage product={product} option={choice} retailImage={retailImage}/></div>
    <div className="event-keepsake-body">
      <h3>{product.title}</h3>
      {product.description && <p>{product.description}</p>}
      <div className="event-keepsake-fields">
        {counts.length > 1 && <label>Photos<select value={count} onChange={event => setFormat({...format,count:Number(event.target.value)})}>
          {counts.map(n => <option value={n} key={n}>{n} photo{n===1?'':'s'}</option>)}
        </select></label>}
        {orientations.length > 1 && <label>Orientation<select value={orientation} onChange={event => setFormat({...format,orientation:event.target.value})}>
          {orientations.map(value => <option key={value} value={value}>{orientationLabel(value)}</option>)}
        </select></label>}
        {designs.length > 1 && <label>Design<select value={choice.id} onChange={event => setFormat({...format,design:event.target.value})}>
          {designs.map((design,index) => <option key={design.id} value={design.id}>Design {index+1}</option>)}
        </select></label>}
      </div>
      <p className="event-keepsake-format">{label(choice)}</p>
      <button className="shop-button" type="button" onClick={() => start(product.key, choice)}>{count ? 'Personalize' : 'Preview design'}</button>
    </div>
  </article>;
}
export default function KeepsakesEventShop({ products, children, enabled = true }) {
  const { collection, retail, retailImage, selected } = useKeepsakesPhotos();
  const [catalogue, setCatalogue] = useState(null);
  const [chosen, setChosen] = useState(null);
  const [sourceChoice,setSourceChoice] = useState(null);
  const [photoIds, setPhotos] = useState([]);
  const [cart, setCart] = useState([]);
  const [checkout, setCheckout] = useState(false);
  const [editingBack,setEditingBack]=useState(false);
  const configuration = useRef(null);
  useEffect(() => { if (chosen) configuration.current?.focus(); }, [chosen]);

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
  const postcardChoices = option && product?.key === 'postcard'
    ? options.filter(item => item.albumId === option.albumId && item.count === option.count && item.products.includes('postcard')) : [];
  const postcardOrientations = [...new Set(postcardChoices.map(item => item.orientation))];
  const backSample = postcardChoices[0];
  function start(productKey, next) {
    setChosen({ productKey, layoutId: next.id });
    const eligibleSelected = selected.filter(id => next.photoIds.includes(id)).slice(0,next.count);
    setPhotos(next.count && next.photoIds.length === next.count ? next.photoIds : eligibleSelected);
    setCheckout(false);
    setEditingBack(false);
  }
  function add(postcard) {
    if (!option || !product || !option.count || selections.length !== option.count || (product.key==='postcard'&&!postcard)) return;
    const item = { product, option, photos: selections, postcard, id: crypto.randomUUID(), collection };
    setCart(items => [...items, item]);
    setChosen(null);
  }

  const items = cart.filter(item => item.collection === collection);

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
        preferredOrientation={preferredOrientation} options={matching} retailImage={retailImage} start={start}/> : null;
    })}
    {product && option && <section ref={configuration} tabIndex={-1} className="event-keepsake-config" aria-label="Personalize your keepsake">
      <h3>{product.title} · {label(option)}</h3>
      {postcardOrientations.length > 1 && <label>Front orientation <select value={option.orientation}
        onChange={event => {
          const next = postcardChoices.find(item => item.orientation === event.target.value);
          if (next) setChosen({ productKey:product.key, layoutId:next.id });
        }}>
        {postcardOrientations.map(value => <option value={value} key={value}>{orientationLabel(value)}</option>)}
      </select></label>}
      {!option.count ? <p>This finished design is available to preview.</p> :
        option.photoIds.length < option.count ? <p>This layout needs {option.count} photos. This link provides {option.photoIds.length}.</p> :
          <p>Choose {option.count === 1 ? 'a photo' : `${option.count} photos in the order you want them placed`}.</p>}
      {!editingBack&&<div className="shop-photo-picker">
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
      <div className="event-keepsake-proof">
       <figure className={product.key==='postcard'?'event-postcard-front':undefined}>
        <div className={product.key==='postcard'?'event-postcard-sheet':undefined}>
         <ProductSampleImage product={product} option={option} retailImage={retailImage}/>
        </div>
        <figcaption>{product.key==='postcard'?'Postcard front example':'Product example'}</figcaption>
       </figure>
      </div>
      {product.key==='postcard'&&editingBack?<KeepsakesSamplePostcard key={option.albumId} sampleId={backSample.id}
       retailImage={retailImage} onBack={()=>setEditingBack(false)} onAdd={add}/>:
       <button type="button" className="shop-button" disabled={selections.length!==option.count}
        onClick={()=>product.key==='postcard'?setEditingBack(true):add()}>
        {product.key==='postcard'?'Design postcard back':'Add to preview cart'}
       </button>}
    </section>}
    {(items.length > 0 || checkout) && <section className="event-keepsake-config" aria-label="Preview cart">
      <h3>Preview cart</h3>
      {items.map(item => <article key={item.id} className="shop-configure">
        <h4>{item.product.title} · {label(item.option)}</h4>
        <div className="event-keepsake-proof">
         <figure><ProductSampleImage product={item.product} option={item.option} retailImage={retailImage}/><figcaption>Product example</figcaption></figure>
         {item.photos.map((id,index)=><figure key={id}><GuestPhoto asset={collection.assets.find(asset=>asset.id===id)} alt={`Photo to print ${index+1}`}/></figure>)}
        </div>
        {item.postcard&&<p>{item.postcard.recipients.length} postcard{item.postcard.recipients.length===1?'':'s'} · sender and recipient addresses entered.</p>}
        <button type="button" onClick={() => setCart(rows => rows.filter(row => row.id !== item.id))}>Remove</button>
      </article>)}
      {items.length > 0 && <button type="button" className="shop-button" onClick={() => {
        setCart(rows => rows.filter(row => row.collection !== collection));
        setCheckout(true);
      }}>Simulate checkout</button>}
      {checkout && <p role="status">Simulated order complete. No payment collected.</p>}
    </section>}
  </>;
}
