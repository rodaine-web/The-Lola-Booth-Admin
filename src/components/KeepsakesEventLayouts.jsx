import { useEffect, useRef, useState } from 'react';
import { api } from '../api/client.js';
import { layoutOrientations, layoutProducts, multiPhotoLayoutProducts, reusableLayoutProducts, sharedPrintLayoutProduct } from '../../shared/keepsakes-event-layouts.js';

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
    <p>Check each orientation you want to offer and upload its finished PNG.</p>
    {error && <p role="alert">{error} <button type="button" onClick={() => {
      setError('');
      setReload(reload + 1);
    }}>Retry</button></p>}
    {!layouts && !error && <p role="status">Loading products…</p>}
    {layouts && <div>
      <p>Photo book and album page previews reuse the shared 4×6 and 6×4 artwork.</p>
      <SharedPrintLayouts path={path} layouts={layouts}
        onSaved={layout => setLayouts(current => ({ ...current, [layout.variant]: layout }))}/>
      {Object.entries(layoutProducts).filter(([product]) => !reusableLayoutProducts.includes(product) && product !== 'photo-book' && product !== 'album').map(([product, label]) => {
        const multiple = multiPhotoLayoutProducts.includes(product);
        const options = layoutOrientations.flatMap(orientation =>
          Array.from({ length: multiple ? 4 : 1 }, (_, index) => {
            const count = index + 1;
            const variant = `${product}:${orientation}${count === 1 ? '' : `:${count}`}`;
            const name = multiple ? `${orientation} · ${count} photo${count === 1 ? '' : 's'}` : orientation;
            return [variant, name];
          }));

        if (layouts[product] || product === 'keychain') options.push([product, 'square']);
        return <fieldset key={product}>
          <legend>{label}</legend>
          {options.map(([variant, orientation]) =>
            <LayoutOption key={variant} layout={layouts[variant]} name={orientation}
              accessibleName={`${label} ${orientation}`} path={`${path}/${encodeURIComponent(variant)}`}
              onSaved={layout => setLayouts(current => ({ ...current, [layout.variant]: layout }))}/>)}
        </fieldset>;
      })}
    </div>}
  </section>;
}

function sharedVariant(orientation, count) {
  return `${sharedPrintLayoutProduct}:${orientation}${count === '1' ? '' : `:${count}`}`;
}

function SharedPrintLayouts({ path, layouts, onSaved }) {
  const [pending, setPending] = useState([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const keys = pending.map(item => sharedVariant(item.orientation, item.count));
  const duplicate = new Set(keys).size !== keys.length;

  async function choose(files) {
    setBusy(true);
    setMessage('');
    const items = [];
    const rejected = [];
    for (const file of files) {
      try {
        if (file.size > 6_250_000 || !/\.png$/i.test(file.name)) throw new Error();
        const bitmap = await createImageBitmap(file);
        const { width, height } = bitmap;
        bitmap.close();
        if (width === height || width * height > 16_000_000) throw new Error();
        const orientation = width > height ? 'landscape' : 'portrait';
        const count = file.name.match(/(?:^|[^a-z0-9])([1-4])[-_ ]*photos?(?:[^a-z0-9]|$)/i)?.[1] ?? '';
        items.push({ file, orientation, count });
      } catch {
        rejected.push(file.name);
      }
    }
    setPending(items);
    if (rejected.length) setMessage(`Choose portrait or landscape PNGs under 6.25 MB and up to 16 megapixels. Skipped ${rejected.join(', ')}.`);
    setBusy(false);
  }

  async function upload(event) {
    event.preventDefault();
    if (duplicate || pending.some(item => !item.count)) return;
    setBusy(true);
    const failed = [];
    for (const item of pending) {
      const variant = sharedVariant(item.orientation, item.count);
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
    <legend>4×6 and 6×4 Layouts</legend>
    <p>Shared by framed photos, photo jackets, simple and premium acrylic blocks, and metal prints.</p>
    <form onSubmit={upload}>
      <label>Select PNGs <input type="file" accept="image/png,.png" multiple disabled={busy}
        onChange={event => {
          const files = Array.from(event.target.files);
          event.target.value = '';
          if (files.length) choose(files);
        }}/></label>
      {pending.map((item, index) => <div key={index}>
        <span>{item.file.name} · {item.orientation}</span>
        <label> Photo count <select value={item.count} required disabled={busy}
          onChange={event => setPending(current => current.map((row, position) =>
            position === index ? { ...row, count: event.target.value, error: '' } : row))}>
          <option value="">Choose</option>
          {[1, 2, 3, 4].map(count => <option key={count} value={count}>{count}</option>)}
        </select></label>
        {item.count && layouts[keys[index]] && <span> · Replaces saved PNG</span>}
        <button type="button" disabled={busy} onClick={() => setPending(current => current.filter((_, position) => position !== index))}>Remove file</button>
        {item.error && <p role="alert">{item.error}</p>}
      </div>)}
      {duplicate && <p role="alert">Choose a different photo count or remove duplicate files for the same orientation.</p>}
      {pending.length > 0 && <button disabled={busy || duplicate || pending.some(item => !item.count)}>Upload {pending.length} PNGs</button>}
      {message && <p role="status">{message}</p>}
    </form>
    {layoutOrientations.flatMap(orientation => ['1', '2', '3', '4'].map(count => {
      const variant = sharedVariant(orientation, count);
      const name = `${orientation === 'portrait' ? '4×6 portrait' : '6×4 landscape'} · ${count} photo${count === '1' ? '' : 's'}`;
      return layouts[variant] && <LayoutOption key={variant} layout={layouts[variant]} name={name}
        accessibleName={name} path={`${path}/${encodeURIComponent(variant)}`} onSaved={onSaved} shared/>;
    }))}
  </fieldset>;
}

function LayoutOption({ name, accessibleName, path, layout, onSaved, shared = false }) {
  const picker = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState(null);
  const [showPreview, setShowPreview] = useState(false);
  const enabled = Boolean(layout?.approved_at);
  const revision = layout?.revision;

  useEffect(() => {
    if (!showPreview || !revision) return;
    let active = true;
    let url;
    api.blob(`${path}/artwork?revision=${revision}`).then(blob => {
      if (!active) return;
      url = URL.createObjectURL(blob);
      setPreview({ revision, url });
    }).catch(error => {
      if (active) {
        setError(error.message);
        setShowPreview(false);
      }
    });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [path, revision, showPreview]);

  async function update(file) {
    setBusy(true);
    setError('');
    try {
      const revision = layout?.revision ?? null;
      const result = file
        ? await api.put(path, { png: await encodePng(file), revision })
        : await api.patch(path, { revision });
      onSaved(result.layout);
    } catch (error) {
      setError(error.status === 409 ? 'This product changed. Refresh the page and try again.' : error.message);
    } finally {
      setBusy(false);
    }
  }

  return <div>
    {shared ? <span>{name}{enabled ? '' : ' · Disabled'}</span> : <label>
      <input type="checkbox" aria-label={accessibleName} checked={enabled} disabled={busy} onChange={() => {
        if (enabled) update();
        else picker.current.click();
      }}/> {name}
    </label>}
    <input ref={picker} type="file" accept="image/png,.png" hidden onChange={event => {
      const file = event.target.files[0];
      event.target.value = '';
      if (!file) return;
      if (file.size > 6_250_000) {
        setError('Choose a PNG under 6.25 MB.');
        return;
      }
      update(file);
    }}/>
    {layout && <>
      <button type="button" disabled={busy} onClick={() => {
        setPreview(null);
        setError('');
        setShowPreview(!showPreview);
      }}>{showPreview ? 'Hide PNG' : 'View PNG'}</button>
      {shared ? enabled && <button type="button" disabled={busy} onClick={() => update()}>Disable</button>
        : <button type="button" disabled={busy} onClick={() => picker.current.click()}>Replace PNG</button>}
    </>}
    {showPreview && (preview?.revision === revision
      ? <img src={preview.url} alt={`${accessibleName} uploaded layout`} style={{ display: 'block', maxWidth: '100%', maxHeight: 240 }}/>
      : <span role="status"> Loading PNG…</span>)}
    {busy && <span role="status"> Saving…</span>}
    {error && <p role="alert">{error}</p>}
  </div>;
}
