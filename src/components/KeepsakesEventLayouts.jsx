import { useEffect, useRef, useState } from 'react';
import { api } from '../api/client.js';
import { layoutOrientations, layoutProducts, multiPhotoLayoutProducts, reusableLayoutProducts } from '../../shared/keepsakes-event-layouts.js';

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
      {Object.entries(layoutProducts).map(([product, label]) => {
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
          {options.map(([variant, orientation]) => {
            const suffix = variant.slice(product.length);
            const sources = suffix && reusableLayoutProducts.includes(product)
              ? reusableLayoutProducts.filter(item => item !== product)
                .map(item => layouts[item + suffix]).filter(source => source?.approved_at)
              : [];
            return <LayoutOption key={variant} layout={layouts[variant]} name={orientation} sources={sources}
              accessibleName={`${label} ${orientation}`} path={`${path}/${encodeURIComponent(variant)}`}
              onSaved={layout => setLayouts(current => ({ ...current, [layout.variant]: layout }))}/>;
          })}
        </fieldset>;
      })}
    </div>}
  </section>;
}

function LayoutOption({ name, accessibleName, path, layout, sources, onSaved }) {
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

  async function update(file, source) {
    setBusy(true);
    setError('');
    try {
      const revision = layout?.revision ?? null;
      let result;
      if (source) {
        result = await api.post(`${path}/reuse`, { source: source.variant, sourceRevision: source.revision, revision });
      } else if (file) {
        result = await api.put(path, { png: await encodePng(file), revision });
      } else {
        result = await api.patch(path, { revision });
      }
      onSaved(result.layout);
    } catch (error) {
      setError(error.status === 409 ? 'This product changed. Refresh the page and try again.' : error.message);
    } finally {
      setBusy(false);
    }
  }

  return <div>
    <label>
      <input type="checkbox" aria-label={accessibleName} checked={enabled} disabled={busy} onChange={() => {
        if (enabled) update();
        else picker.current.click();
      }}/> {name}
    </label>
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
    {!enabled && sources.length > 0 && <select aria-label={`Reuse a layout for ${accessibleName}`}
      value="" disabled={busy} onChange={event => {
        const source = sources.find(item => item.variant === event.target.value);
        if (source) update(null, source);
      }}>
      <option value="" disabled>Use an uploaded layout</option>
      {sources.map(source => <option key={source.variant} value={source.variant}>
        {layoutProducts[source.variant.split(':')[0]]}
      </option>)}
    </select>}
    {layout && <>
      <button type="button" disabled={busy} onClick={() => {
        setPreview(null);
        setError('');
        setShowPreview(!showPreview);
      }}>{showPreview ? 'Hide PNG' : 'View PNG'}</button>
      <button type="button" disabled={busy} onClick={() => picker.current.click()}>Replace PNG</button>
    </>}
    {showPreview && (preview?.revision === revision
      ? <img src={preview.url} alt={`${accessibleName} uploaded layout`} style={{ display: 'block', maxWidth: '100%', maxHeight: 240 }}/>
      : <span role="status"> Loading PNG…</span>)}
    {busy && <span role="status"> Saving…</span>}
    {error && <p role="alert">{error}</p>}
  </div>;
}
