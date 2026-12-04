import {useEffect, useRef, useState} from 'react';
import {api} from '../api/client.js';

export default function KeepsakesStripCaptureEditor({base, media, sessions, onSaved}) {
  const [source, setSource] = useState('');
  const [image, setImage] = useState('');
  const [areas, setAreas] = useState([]);
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const start = useRef(null);
  const mapped = new Set(sessions.flatMap(session => [session.anchor_media_id, ...session.assets.map(asset => asset.media_id)]));
  const strips = media.filter(photo => photo.status === 'VISIBLE' && !mapped.has(photo.id));

  useEffect(() => {
    if (!source) return;
    let active = true;
    let url;
    api.blob('/gallery-admin/media/' + source).then(blob => {
      if (!active) return;
      url = URL.createObjectURL(blob);
      setImage(url);
    }).catch(err => {if (active) setError(err.message);});
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [source]);

  const point = event => {
    const rect = event.currentTarget.getBoundingClientRect();
    const clamp = value => Math.min(1, Math.max(0, value));
    return {x: clamp((event.clientX - rect.left) / rect.width), y: clamp((event.clientY - rect.top) / rect.height)};
  };
  const box = (a, b) => ({x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(a.x - b.x), height: Math.abs(a.y - b.y)});
  const stopDrawing = () => {start.current = null; setDraft(null);};
  const selectStrip = event => {
    stopDrawing();
    setAreas([]);
    setImage('');
    setError('');
    setSource(event.target.value);
  };
  const save = async () => {
    setBusy(true);
    setError('');
    try {
      const result = await api.post(base + '/strip-captures', {anchorMediaId: source, areas});
      setSource('');
      setImage('');
      setAreas([]);
      onSaved(result.captureCount);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return <section className="ka-panel">
    <h3>Separate captures from a published strip</h3>
    <p>Choose a strip and draw a box inside each photo border in the order guests should see the captures.</p>
    <label>Published strip
      <select value={source} onChange={selectStrip} disabled={busy}>
        <option value="">Choose a strip</option>
        {strips.map(photo => <option key={photo.id} value={photo.id}>{photo.filename}</option>)}
      </select>
    </label>
    {image && <div style={{marginBlock: 12}}>
      <div style={{position: 'relative', display: 'inline-block', maxWidth: '100%', touchAction: 'none', cursor: 'crosshair'}}
        onPointerDown={event => {
          if (busy || areas.length >= 4 || event.button !== 0 || start.current) return;
          start.current = point(event);
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={event => {if (start.current && event.currentTarget.hasPointerCapture(event.pointerId)) setDraft(box(start.current, point(event)));}}
        onPointerUp={event => {
          if (!start.current || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
          const region = box(start.current, point(event));
          if (region.width >= .01 && region.height >= .01) setAreas(current => [...current, region]);
          stopDrawing();
        }}
        onPointerCancel={stopDrawing}>
        <img src={image} draggable={false} alt="Published strip for selecting capture areas"
          style={{display: 'block', maxWidth: '100%', maxHeight: 700, width: 'auto', height: 'auto', pointerEvents: 'none'}}/>
        {[...areas, ...(draft ? [draft] : [])].map((region, index) =>
          <div key={index} style={{position: 'absolute', pointerEvents: 'none', boxSizing: 'border-box', border: '2px solid #147356',
            left: region.x * 100 + '%', top: region.y * 100 + '%', width: region.width * 100 + '%', height: region.height * 100 + '%'}}>
            <span style={{background: '#147356', color: '#fff', paddingInline: 4}}>{index + 1}</span>
          </div>)}
      </div>
      <p>{areas.length} of 4 captures marked</p>
      <div className="ka-actions">
        <button type="button" disabled={busy || !areas.length} onClick={() => setAreas(current => current.slice(0, -1))}>Undo last capture</button>
        <button type="button" disabled={busy || areas.length < 2} onClick={save}>{busy ? 'Saving captures…' : 'Save captures'}</button>
      </div>
    </div>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
