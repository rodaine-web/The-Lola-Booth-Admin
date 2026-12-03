import { transparentOpenings } from '../../shared/keepsakes-layout-openings.js';
import { useEffect, useState } from 'react';
import { api } from '../api/client.js';
import CoreKeepsakePreview from './CoreKeepsakePreview.jsx';
import './keepsakes-event-layouts.css';
import { keepsakesCoreProduct } from '../../shared/keepsakes-core-catalogue.js';
import { layoutProducts, sharedPrintPreviewProducts, sharedPrintLayoutProduct } from '../../shared/keepsakes-event-layouts.js';

function encodePng(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = () => reject(new Error('The PNG could not be read.'));
    reader.readAsDataURL(file);
  });
}

export default function KeepsakesEventLayouts({ base }) {
  const path = `${base}/event-layouts`;
  const [layouts, setLayouts] = useState(null);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    api.get(path).then(({ layouts }) => {
      if (active) setLayouts(Object.fromEntries(layouts.map(layout => [layout.variant, layout])));
    }).catch(error => { if (active) setError(error.message); });
    return () => { active = false; };
  }, [path, reload]);

  return <section className="panel">
    <h2>Keepsakes Layouts</h2>
    <p>Upload your finished designs. Saved artwork appears in the product previews below.</p>
    {error && <p role="alert">{error} <button type="button" onClick={() => {
      setError('');
      setReload(reload + 1);
    }}>Retry</button></p>}
    {!layouts && !error && <p role="status">Loading products…</p>}
    {layouts && <>
      <div style={{ display:'grid', gap:12 }}>
        {['keychain','magnet',sharedPrintLayoutProduct].map(group =>
          <LayoutUploads key={group} group={group} path={path} layouts={layouts}
            onSaved={layout => setLayouts(current => ({ ...current, [layout.variant]: layout }))}/>)}
      </div>
      <p>Photo books and albums reuse the shared 4×6 and 6×4 artwork.</p>
      <EventProductPreviews path={path} layouts={layouts}/>
    </>}
  </section>;
}

function variantKey(group, orientation, count) {
  if (orientation === 'square') return group;
  return `${group}:${orientation}${count === '1' ? '' : `:${count}`}`;
}

function layoutLabel(variant) {
  const [, orientation = 'square', count = '1'] = variant.split('~')[0].split(':');
  const format = orientation === 'portrait' ? 'Portrait' : orientation === 'landscape' ? 'Landscape' : 'Square';
  return count === 'display' ? `${format} · Finished artwork` : `${format} · ${count} photo${count === '1' ? '' : 's'}`;
}

function LayoutUploads({ group, path, layouts, onSaved }) {
  const shared = group === sharedPrintLayoutProduct;
  const [pending, setPending] = useState([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function choose(files) {
    setBusy(true);
    setMessage('');
    const items = [];
    const rejected = [];
    for (const file of files) {
      try {
        if (file.size > 9_000_000 || !/\.png$/i.test(file.name)) throw new Error();
        const bitmap = await createImageBitmap(file);
        const { width, height } = bitmap;
        let count = '1';
        try {
          if ((shared && width === height) || width * height > 16_000_000) throw new Error();
          if (shared) {
            const scale = 700 / Math.max(width, height);
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(width * scale));
            canvas.height = Math.max(1, Math.round(height * scale));
            const context = canvas.getContext('2d', { willReadFrequently: true });
            context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
            const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
            const openings = transparentOpenings(pixels, canvas.width, canvas.height).length;
            count = openings >= 1 && openings <= 4 ? String(openings) : 'display';
          }
        } finally {
          bitmap.close();
        }
        const orientation = width === height ? 'square' : width > height ? 'landscape' : 'portrait';
        const base = variantKey(group, orientation, count);
        const bytes = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
        const fingerprint = Array.from(new Uint8Array(bytes).slice(0,16), byte => byte.toString(16).padStart(2,'0')).join('');
        const variant = `${base}~${fingerprint}`;
        if (!items.some(item => item.variant === variant)) items.push({ file, orientation, variant });
      } catch {
        rejected.push(file.name);
      }
    }
    setPending(items);
    if (rejected.length) setMessage(`Choose ${shared ? 'portrait or landscape ' : ''}PNGs under 9 MB and up to 16 megapixels. Skipped ${rejected.join(', ')}.`);
    setBusy(false);
  }

  async function upload(event) {
    event.preventDefault();
    setBusy(true);
    const failed = [];
    for (const item of pending) {
      const { variant } = item;
      if (layouts[variant]?.approved_at) continue;
      try {
        const { layout } = await api.put(`${path}/${encodeURIComponent(variant)}`, {
          png: await encodePng(item.file), revision: layouts[variant]?.revision ?? null
        });
        onSaved(layout);
      } catch (error) {
        failed.push({ ...item, error: error.message });
      }
    }
    const saved = pending.length - failed.length;
    setMessage(`${saved} of ${pending.length} layouts saved.`);
    setPending(failed);
    setBusy(false);
  }

  return <fieldset>
    <legend>{shared ? 'Shared 4×6 and 6×4 layouts' : layoutProducts[group]}</legend>
    {shared && <p>Frames, photo jackets, acrylic blocks, metal prints, and postcard fronts.</p>}
    <form onSubmit={upload}>
      <label>Upload PNGs <input type="file" aria-label={`Upload ${shared ? 'shared print' : layoutProducts[group]} PNGs`} accept="image/png,.png" multiple disabled={busy}
        onChange={event => {
          const files = Array.from(event.target.files);
          event.target.value = '';
          if (files.length) choose(files);
        }}/></label>
      {pending.map((item, index) => <div key={index}>
        <span>{item.file.name} · {item.orientation}</span>
        {layouts[item.variant]?.approved_at && <span> · Already saved</span>}
        <button type="button" disabled={busy} onClick={() => setPending(current => current.filter((_, position) => position !== index))}>Remove file</button>
        {item.error && <p role="alert">{item.error}</p>}
      </div>)}
      {pending.length > 0 && <button disabled={busy}>Upload {pending.length} PNGs</button>}
      {message && <p role="status">{message}</p>}
    </form>
    {Object.values(layouts).filter(layout => layout.variant.split('~')[0].split(':')[0] === group).map(layout =>
      <SavedLayout key={layout.variant} layout={layout} path={path} onSaved={onSaved}/>)}
  </fieldset>;
}

function SavedLayout({ layout, path, onSaved }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function disable() {
    setBusy(true);
    try {
      const result = await api.patch(`${path}/${encodeURIComponent(layout.variant)}`, { revision:layout.revision });
      onSaved(result.layout);
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }
  return <div>
    <span>{layoutLabel(layout.variant)}{layout.approved_at ? '' : ' · Disabled'}</span>{' '}
    {layout.approved_at && <button type="button" disabled={busy} onClick={disable}>Disable</button>}
    {error && <p role="alert">{error}</p>}
  </div>;
}

function useArtwork(path, rows) {
  const [images, setImages] = useState({});
  const keys = rows.map(row => JSON.stringify([row.variant,row.revision])).sort().join('\n');
  useEffect(() => {
    let current = true;
    const urls = [];
    setImages({});
    const requests = keys ? keys.split('\n').map(key => {
      const [variant,revision] = JSON.parse(key);
      return [revision, `${path}/${encodeURIComponent(variant)}/artwork?revision=${revision}`];
    }) : [];
    if (requests.some(([, url]) => url.includes('shared-print'))) requests.push(['back', `${path}/postcard-back`]);
    for (const [key,url] of requests) {
      api.blob(url).then(blob => {
        if (!current) return;
        const src = URL.createObjectURL(blob);
        urls.push(src);
        setImages(previous => ({ ...previous, [key]:{src} }));
      }).catch(error => {
        if (current) setImages(previous => ({ ...previous, [key]:{error:error.message} }));
      });
    }
    return () => { current = false; urls.forEach(url => URL.revokeObjectURL(url)); };
  }, [path,keys]);
  return images;
}

function EventProductPreviews({ path, layouts }) {
  const rows = Object.values(layouts).filter(layout => layout.approved_at &&
    ['keychain','magnet',sharedPrintLayoutProduct].includes(layout.variant.split('~')[0].split(':')[0]));
  const images = useArtwork(path, rows);
  return <section aria-label="Product previews">
    <h3>Product previews</h3>
    {!rows.length && <p>Upload a layout to see it on its products here.</p>}
    <div className="event-layout-preview-grid">
      {['keychain','magnet',...sharedPrintPreviewProducts].map(key => {
        const group = sharedPrintPreviewProducts.includes(key) ? sharedPrintLayoutProduct : key;
        const options = rows.filter(row => row.variant.split('~')[0].split(':')[0] === group);
        const product = keepsakesCoreProduct(key);
        return options.length > 0 && product && <EventProductCard key={key} product={product} options={options} images={images}/>;
      })}
    </div>
  </section>;
}

function EventProductCard({ product, options, images }) {
  const [selected, setSelected] = useState('');
  const option = options.find(item => item.variant === selected) || options[0];
  const artwork = images[option.revision];
  const back = images.back;
  return <article className="panel">
    <h4>{product.title}</h4>
    {options.length === 1 ? <p>{layoutLabel(option.variant)}</p> :
      <label>Layout <select value={option.variant} onChange={event => setSelected(event.target.value)}>
        {options.map((item,index) => <option key={item.variant} value={item.variant}>{layoutLabel(item.variant)} · Design {index+1}</option>)}
      </select></label>}
    {artwork?.src ? <CoreKeepsakePreview product={product} artworkUrl={artwork.src}/> :
      <p role={artwork?.error ? 'alert' : 'status'}>{artwork?.error || 'Loading artwork…'}</p>}
    {product.key === 'postcard' && <figure>
      {back?.src ? <img src={back.src} alt="Configured postcard back" style={{ maxWidth:'100%' }}/> :
        <p role={back?.error ? 'alert' : 'status'}>{back?.error || 'Loading postcard back…'}</p>}
      <figcaption>Postcard back</figcaption>
    </figure>}
  </article>;
}
