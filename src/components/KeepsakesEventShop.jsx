import { useEffect, useRef, useState } from 'react';
import { GuestPhoto, useKeepsakesPhotos } from '../contexts/KeepsakesPhotos.jsx';
import CoreKeepsakePreview from './CoreKeepsakePreview.jsx';
import {demoExamples} from './keepsakes-demo-examples.js';
import './keepsakes-event-shop.css';

const label = option => (option.count === 0 ? `${option.orientation === 'landscape' ? 'Landscape' : 'Portrait'} · Finished design` : (option.orientation === 'portrait' ? 'Portrait' :
  option.orientation === 'landscape' ? 'Landscape' : 'Square') +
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

function EventCardPreview({ product, option, retailImage }) {
  const photoIds = option.photoIds.slice(0, option.count);
  const proof = usePreview(`event-layouts/${option.id}/preview`, { photoIds }, retailImage);
  if (proof?.url) return <CoreKeepsakePreview product={product} artworkUrl={proof.url} photographic/>;
  return <p className="event-keepsake-body" role={proof?.error ? 'alert' : 'status'}>
    {proof?.error || 'Preparing your keepsake…'}
  </p>;
}

function DemoProductCardImage({ product }) {
  const example = demoExamples[product.key];
  const [x,y,width,height] = example.bounds;
  return <div className="event-demo-example" style={{aspectRatio:example.ratio,
     width:`${Math.min(100, example.ratio * 100)}%`}}>
    <img src={`/brand/keepsakes-demo/${product.key}.webp`} alt={`${product.title} product example`}
      loading="lazy" style={{left:`${-100*x/width}%`,top:`${-100*y/height}%`,
        width:`${100/width}%`,height:`${100/height}%`}}/>
  </div>;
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
    <div className="event-keepsake-visual">
      {demoExamples[product.key]?.orientation === choice.orientation ? <DemoProductCardImage product={product}/> :
        <EventCardPreview product={product} option={choice} retailImage={retailImage}/>}
    </div>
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
  const configuration = useRef(null);
  useEffect(() => { if (chosen) configuration.current?.focus(); }, [chosen]);

  useEffect(() => {
    if (!collection || !enabled) return;
    let active = true;
    retail('event-layouts').then(result => { if(active) setCatalogue({ collection, options: result.options }); })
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
  const previewPath = option
    ? `event-layouts/${option.id}/preview` : '';
  const proof = usePreview(previewPath, { photoIds: selections }, retailImage);
  const postcardChoices = option && product?.key === 'postcard'
    ? options.filter(item => item.albumId === option.albumId && item.count === option.count && item.products.includes('postcard')) : [];
  const postcardOrientations = [...new Set(postcardChoices.map(item => item.orientation))];
  const backLayout = option && product?.key === 'postcard'
    ? options.find(item => item.albumId === option.albumId && item.products.includes('postcard')) : null;
  const back = usePreview(backLayout ? `event-layouts/${backLayout.id}/postcard-back` : '', null, retailImage);

  function start(productKey, next) {
    setChosen({ productKey, layoutId: next.id });
    const eligibleSelected = selected.filter(id => next.photoIds.includes(id)).slice(0,next.count);
    setPhotos(next.count && next.photoIds.length === next.count ? next.photoIds : eligibleSelected);
    setCheckout(false);
  }
  function add() {
    if (!proof?.url || !option || !product || !option.count || selections.length !== option.count) return;
    const item = { product, option, photos: selections, id: crypto.randomUUID(), collection };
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
      <div className="shop-photo-picker">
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
      </div>
      <div className="event-keepsake-proof">
        {proof?.url && <>
          <figure><CoreKeepsakePreview product={product} artworkUrl={proof.url} photographic/><figcaption>Your product preview</figcaption></figure>
          <figure><img src={proof.url} alt="Personalized artwork"/><figcaption>{product.key === 'postcard' ? 'Postcard front artwork' : 'Your layout proof'}</figcaption></figure>
        </>}
        {back?.url && <figure><img src={back.url} alt="Configured postcard back"/><figcaption>Postcard back</figcaption></figure>}
      </div>
      {previewPath && !proof && <p role="status">Preparing your preview…</p>}
      {(proof?.error || back?.error) && <p role="alert">{proof?.error || back?.error}</p>}
      <button type="button" className="shop-button" disabled={!proof?.url || !option.count || selections.length !== option.count || (product.key === 'postcard' && !back?.url)} onClick={add}>Add to preview cart</button>
    </section>}
    {(items.length > 0 || checkout) && <section className="event-keepsake-config" aria-label="Preview cart">
      <h3>Preview cart</h3>
      {items.map(item => <p key={item.id}>{item.product.title} · {label(item.option)}
        {' '}<button type="button" onClick={() => setCart(rows => rows.filter(row => row.id !== item.id))}>Remove</button></p>)}
      {items.length > 0 && <button type="button" className="shop-button" onClick={() => {
        setCart(rows => rows.filter(row => row.collection !== collection));
        setCheckout(true);
      }}>Simulate checkout</button>}
      {checkout && <p role="status">Simulated order complete. No payment collected.</p>}
    </section>}
  </>;
}
