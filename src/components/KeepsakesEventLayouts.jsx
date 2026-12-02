import { useEffect, useRef, useState } from 'react';
import { api } from '../api/client.js';
import { layoutVariants } from '../../shared/keepsakes-event-layouts.js';

function useImageUrls(files) {
  const [urls, setUrls] = useState([]);
  useEffect(() => {
    const next = files.map(file => file && URL.createObjectURL(file));
    setUrls(next);
    return () => next.forEach(url => url && URL.revokeObjectURL(url));
  }, [files]);
  return urls;
}

function encodePng(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export default function KeepsakesEventLayouts({ base, captures }) {
  const [variant, setVariant] = useState(layoutVariants[0]);
  return <section>
    <h2>Event product layouts</h2>
    <label>Product layout
      <select value={variant.id} onChange={event => setVariant(layoutVariants.find(item => item.id === event.target.value))}>
        {layoutVariants.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
      </select>
    </label>
    <LayoutEditor key={variant.id} path={`${base}/event-layouts/${encodeURIComponent(variant.id)}`} variant={variant} captures={captures}/>
  </section>;
}

function LayoutEditor({ path, variant, captures }) {
  const [saved, setSaved] = useState(null);
  const [artwork, setArtwork] = useState([]);
  const [windows, setWindows] = useState([]);
  const [choices, setChoices] = useState(() => Array.from({length: variant.count}, (_, index) => index));
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [simulation, setSimulation] = useState(false);
  const [drawing, setDrawing] = useState(null);
  const start = useRef(null);
  const [overlay] = useImageUrls(artwork);
  const photos = useImageUrls(captures);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const { layout } = await api.get(path);
        if (!layout || !active) return;
        const png = await api.blob(`${path}/artwork?revision=${layout.revision}`);
        if (!active) return;
        setSaved(layout);
        setWindows(layout.windows);
        setArtwork([png]);
      } catch (error) {
        if (active) setError(error.message);
      } finally {
        if (active) setBusy(false);
      }
    }
    load();
    return () => { active = false; };
  }, [path]);

  async function save(approve = false) {
    setBusy(true);
    setError('');
    try {
      const result = approve
        ? await api.post(`${path}/approve`, { revision: saved.revision })
        : await api.put(path, { png: await encodePng(artwork[0]), windows, revision: saved?.revision ?? null });
      setSaved(result.layout);
      setDirty(false);
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }

  function point(event) {
    const rect = event.currentTarget.getBoundingClientRect();
    const clamp = value => Math.max(0, Math.min(value, 1));
    return { x: clamp((event.clientX - rect.left) / rect.width), y: clamp((event.clientY - rect.top) / rect.height) };
  }

  function dragBox(event) {
    const end = point(event);
    return { x: Math.min(start.current.x, end.x), y: Math.min(start.current.y, end.y),
      w: Math.abs(start.current.x - end.x), h: Math.abs(start.current.y - end.y) };
  }

  const approved = saved?.approved_at && !dirty;
  const boxStyle = box => ({position:'absolute', left:`${box.x * 100}%`, top:`${box.y * 100}%`, width:`${box.w * 100}%`, height:`${box.h * 100}%`});
  return <>
    <p>{approved ? 'Approved for staging preview' : saved && !dirty ? 'Draft saved' : dirty ? 'Unsaved layout' : 'Upload the event’s transparent PNG and map its photo openings.'}</p>
    {error && <p role="alert">{error}</p>}
    <fieldset disabled={busy}>
      <label>Event layout PNG<input type="file" accept="image/png" onChange={event => {
        const file = event.target.files[0];
        if (!file) return;
        if (file.type !== 'image/png' || file.size > 6_250_000) {
          setError('Choose a PNG under 6.25 MB.');
          return;
        }
        setError('');
        setArtwork([file]);
        setWindows([]);
        setDirty(true);
        setSimulation(false);
        event.target.value = '';
      }}/></label>
      {overlay && <>
        {!simulation && <p>Drag a rectangle over each opening in photo order. {windows.length} of {variant.count} mapped.</p>}
        <div style={{position:'relative', width:'fit-content', maxWidth:'100%', touchAction:'none', userSelect:'none', overflow:'hidden'}}
          onPointerDown={event => {
            if (busy || simulation || windows.length >= variant.count || event.button !== 0) return;
            start.current = point(event);
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={event => { if (start.current) setDrawing(dragBox(event)); }}
          onPointerCancel={() => { start.current = null; setDrawing(null); }}
          onPointerUp={event => {
            if (!start.current) return;
            const box = dragBox(event);
            start.current = null;
            setDrawing(null);
            if (box.w < .01 || box.h < .01) return;
            setWindows([...windows, box]);
            setDirty(true);
          }}>
          <img src={overlay} draggable="false" alt="Uploaded product artwork" style={{display:'block', maxWidth:'100%', maxHeight:480, width:'auto', visibility:'hidden'}}/>
          {windows.map((box, index) => photos[captures.length === 1 ? 0 : choices[index]] && <img key={index} src={photos[captures.length === 1 ? 0 : choices[index]]} alt="" style={{...boxStyle(box), objectFit:'cover', pointerEvents:'none'}}/>)}
          <img src={overlay} draggable="false" alt="" style={{position:'absolute', inset:0, width:'100%', height:'100%', pointerEvents:'none'}}/>
          {!simulation && [...windows, ...(drawing ? [drawing] : [])].map((box, index) =>
            <span key={index} style={{...boxStyle(box), border:'2px dashed #7c3aed', color:'#fff', textShadow:'0 1px 4px #000', pointerEvents:'none'}}>{index + 1}</span>)}
        </div>
        {!simulation && <button type="button" disabled={!windows.length} onClick={() => { setWindows(windows.slice(0,-1)); setDirty(true); }}>Undo last opening</button>}
        <button type="button" disabled={!dirty || windows.length !== variant.count} onClick={() => save()}>Save draft</button>
        <button type="button" disabled={!saved || dirty || approved} onClick={() => save(true)}>Approve layout</button>
        {approved && <button type="button" onClick={() => setSimulation(!simulation)}>{simulation ? 'Back to layout' : 'Preview customer photo picker'}</button>}
        {simulation && (captures.length ? windows.map((_, index) => <label key={index}>Opening {index + 1}
          <select value={captures.length === 1 ? 0 : choices[index] < Math.min(captures.length, 4) ? choices[index] : ''} disabled={captures.length === 1}
            onChange={event => setChoices(choices.map((choice, slot) => slot === index ? Number(event.target.value) : choice))}>
            <option value="" disabled>Choose a photo</option>
            {captures.slice(0,4).map((file, photo) => <option key={photo} value={photo}>Photo {photo + 1}</option>)}
          </select>
        </label>) : <p>Load a saved gallery session or upload matching captures below to preview the customer’s choices.</p>)}
      </>}
    </fieldset>
  </>;
}
