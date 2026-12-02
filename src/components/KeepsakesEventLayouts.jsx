import { useEffect, useRef, useState } from 'react';
import { api } from '../api/client.js';
import { layoutProducts } from '../../shared/keepsakes-event-layouts.js';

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
    <p>Check the products you want to offer and upload the finished PNG for each product.</p>
    {error && <p role="alert">{error} <button type="button" onClick={() => {
      setError('');
      setReload(reload + 1);
    }}>Retry</button></p>}
    {!layouts && !error && <p role="status">Loading products…</p>}
    {layouts && <div>
      {Object.entries(layoutProducts).map(([product, label]) =>
        <LayoutOption key={product} layout={layouts[product]} name={label}
          path={`${path}/${product}`}
          onSaved={layout => setLayouts(current => ({ ...current, [layout.variant]: layout }))}/>)}
    </div>}
  </section>;
}

function LayoutOption({ name, path, layout, onSaved }) {
  const picker = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const enabled = Boolean(layout?.approved_at);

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
    <label>
      <input type="checkbox" checked={enabled} disabled={busy} onChange={() => {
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
    {enabled && <button type="button" disabled={busy} onClick={() => picker.current.click()}>Replace PNG</button>}
    {busy && <span role="status"> Saving…</span>}
    {error && <p role="alert">{error}</p>}
  </div>;
}
