import { useEffect, useRef, useState } from 'react';
import { GuestPhoto, useKeepsakesPhotos } from '../contexts/KeepsakesPhotos.jsx';
import CoreKeepsakePreview from './CoreKeepsakePreview.jsx';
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

function EventCardPreview({ product, option, selected, retailImage }) {
  const eligible = new Set(option.photoIds);
  const selectedIds = selected.filter(id => eligible.has(id));
  const photoIds = [...new Set([...selectedIds, ...option.photoIds])].slice(0, option.count);
  const proof = usePreview(`event-layouts/${option.id}/preview`, { photoIds }, retailImage);
  if (proof?.url) return <CoreKeepsakePreview product={product} artworkUrl={proof.url} photographic/>;
  return <p className="event-keepsake-body" role={proof?.error ? 'alert' : 'status'}>
    {proof?.error || 'Putting your photo into the event layout…'}
  </p>;
}
export default function KeepsakesEventShop({ products, onProducts }) {
  const { collection, retail, retailImage, selected } = useKeepsakesPhotos();
  const [catalogue, setCatalogue] = useState(null);
  const [chosen, setChosen] = useState(null);
  const [photoIds, setPhotos] = useState([]);
  const [cart, setCart] = useState([]);
  const [checkout, setCheckout] = useState(false);
  const configuration = useRef(null);
  useEffect(() => { if (chosen) configuration.current?.focus(); }, [chosen]);

  useEffect(() => {
    if (!collection) return;
    let active = true;
    retail('event-layouts').then(result => { if(active) setCatalogue({ collection, options: result.options }); })
      .catch(() => { if(active) setCatalogue({ collection, options: [] }); });
    return () => { active = false; };
  }, [collection, retail]);

  const options = catalogue?.collection === collection ? catalogue.options : [];
  const available = products.filter(product => options.some(option => option.products.includes(product.key)));
  const productKeys = available.map(item => item.key).join(',');
  useEffect(() => { onProducts(productKeys); }, [onProducts, productKeys]);
  const product = available.find(item => item.key === chosen?.productKey);
  const option = options.find(item => item.id === chosen?.layoutId && item.products.includes(product?.key));
  const selections = option ? photoIds.filter(id => option.photoIds.includes(id)) : [];
  const previewPath = option
    ? `event-layouts/${option.id}/preview` : '';
  const proof = usePreview(previewPath, { photoIds: selections }, retailImage);
  const back = usePreview(option && product?.key === 'postcard' ? `event-layouts/${option.id}/postcard-back` : '', null, retailImage);

  function start(productKey, next) {
    setChosen({ productKey, layoutId: next.id });
    const eligibleSelected = selected.filter(id => next.photoIds.includes(id)).slice(0,next.count);
    setPhotos(next.count && next.photoIds.length === 1 ? [next.photoIds[0]] : eligibleSelected);
    setCheckout(false);
  }
  function add() {
    if (!proof?.url || !option || !product || !option.count || selections.length !== option.count) return;
    const item = { product, option, photos: selections, id: crypto.randomUUID(), collection };
    setCart(items => [...items, item]);
    setChosen(null);
  }

  if (!available.length) return null;
  const items = cart.filter(item => item.collection === collection);

  return <section className="shop-section event-keepsakes">
    <h2>Your event’s keepsakes</h2>
    <p>Staging preview · Try personalization and a simulated checkout.</p>
    <div className="shop-products">
      {available.map(item => <article className="shop-product" key={item.key}>
        <EventCardPreview product={item} option={options.find(variant => variant.products.includes(item.key) && variant.count === 1) ??
            options.find(variant => variant.products.includes(item.key))}
          selected={selected} retailImage={retailImage}/>
        <div className="event-keepsake-body">
          <h3>{item.title}</h3>
          {options.filter(variant => variant.products.includes(item.key)).map((variant,index) =>
            <button className="event-keepsake-option" type="button" key={variant.id} onClick={() => start(item.key, variant)}>
              {variant.event ? `${variant.event} · ` : ''}{label(variant)} · Design {index+1}
            </button>)}
        </div>
      </article>)}
    </div>
    {product && option && <section ref={configuration} tabIndex={-1} className="event-keepsake-config" aria-label="Personalize your keepsake">
      <h3>{product.title} · {label(option)}</h3>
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
  </section>;
}
