import KeepsakesEventLayouts from './KeepsakesEventLayouts.jsx';
import { useEffect, useState } from 'react';
import { api } from '../api/client.js';
import { photoLayout } from '../../shared/keepsakes-photo-layout.js';
import './keepsakes-layout-proof.css';

const products = {
  keychain: { label: 'Photo keychain', slots: 2, portrait: true },
  magnet: { label: 'Photo magnet', slots: 1, portrait: false },
  strip: { label: 'Printed strip', slots: 3, portrait: true },
  'framed-photo': { label: 'Framed print', slots: 2, portrait: true },
  'jacketed-print': { label: 'Photo in a jacket', slots: 1, portrait: true },
  'acrylic-display': { label: 'Simple acrylic block', slots: 1, portrait: true },
  'premium-acrylic': { label: 'Premium UV acrylic block', slots: 1, portrait: true },
  'metal-print': { label: 'Metal photo print', slots: 1, portrait: false },
  postcard: { label: 'Postcard', slots: 1, portrait: false },
  'photo-book': { label: 'Photo book & album spread', slots: 3, portrait: false, columns: 3 },
  'edited-photo': { label: 'Digital DSLR photo', slots: 1, digital: true },
  'edited-strip': { label: 'Digital branded strip', slots: 0, digital: true },
  'edited-package': { label: 'Digital package', slots: 1, digital: true }
};

async function decode(file) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 30 * 1024 * 1024) {
    throw new Error('Choose a JPEG, PNG or WebP image under 30 MB.');
  }
  const image = await createImageBitmap(file);
  if (image.width * image.height > 60_000_000) {
    image.close();
    throw new Error('Choose an image with fewer than 60 megapixels.');
  }
  return image;
}

function exportPng(canvas) {
  return new Promise((resolve, reject) => canvas.toBlob(
    blob => blob ? resolve(blob) : reject(new Error('The proof could not be exported.')), 'image/png'));
}

async function renderSingle(file, size) {
  const image = await decode(file);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = size?.width ?? image.width;
    canvas.height = size?.height ?? image.height;
    if (size && Math.abs(canvas.width / canvas.height - image.width / image.height) > .005) {
      throw new Error('The postcard back artwork must match the front aspect ratio.');
    }
    const context = canvas.getContext('2d');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await exportPng(canvas);
  } finally {
    image.close();
  }
}

async function renderProof({ files, artwork, title, color, ink, width, height, portrait, crops, wholeStrip, columns = 1 }) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  const margin = Math.round(Math.min(width, height) * .06);
  const footer = title ? Math.round(height * .16) : 0;
  const images = [];
  try {
    for (const file of artwork ? [...files, artwork] : files) images.push(await decode(file));
    context.fillStyle = color;
    context.fillRect(0, 0, width, height);
    if (artwork) {
      const background = images.at(-1);
      const { crop } = photoLayout(background.width, background.height, { widthPx: width, heightPx: height }, { fit: 'cover' });
      context.drawImage(background, crop.left, crop.top, crop.width, crop.height, 0, 0, width, height);
    }
    const rows = Math.ceil(files.length / columns);
    const w = Math.floor((width - margin * (columns + 1)) / columns);
    const h = Math.floor((height - margin * (rows + 1) - footer) / rows);
    for (let i = 0; i < files.length; i++) {
      const image = images[i];
      const { crop, target } = photoLayout(image.width, image.height, { widthPx: w, heightPx: h },
        wholeStrip ? { fit: 'contain' } : { fit: 'cover', x: crops[i].x, y: crops[i].y });
      context.drawImage(image, crop.left, crop.top, crop.width, crop.height,
        margin + (i % columns) * (w + margin) + target.left, margin + Math.floor(i / columns) * (h + margin) + target.top, target.width, target.height);
    }
    if (title) {
      context.fillStyle = ink;
      context.font = `bold ${Math.min(footer * .54, width * (portrait ? .10 : .08))}px Georgia`;
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillText(title, width / 2, height - (footer + margin) / 2, width - margin * 2);
    }
    return await exportPng(canvas);
  } finally {
    images.forEach(image => image.close());
  }
}

function useObjectUrl(value) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const next = value ? URL.createObjectURL(value) : '';
    setUrl(next);
    return () => { if (next) URL.revokeObjectURL(next); };
  }, [value]);
  return url;
}

export default function KeepsakesLayoutProof({ albumId }) {
  const [gallery, setGallery] = useState(null);
  const [sessionId, setSessionId] = useState('');
  const [sessionError, setSessionError] = useState('');
  const base = `/keepsakes-admin/albums/${albumId}`;
  useEffect(() => {
    let active = true;
    api.get(base).then(data => { if (active) setGallery(data); })
      .catch(error => { if (active) setSessionError(error.message); });
    return () => { active = false; };
  }, [base]);
  const [strip, setStrip] = useState(null);
  const [artwork, setArtwork] = useState(null);
  const [back, setBack] = useState(null);
  const [captures, setCaptures] = useState([]);
  const [product, setProduct] = useState('keychain');
  const [slots, setSlots] = useState([0, 1, 2]);
  const [crops, setCrops] = useState(() => Array.from({ length: 3 }, () => ({x: .5,y: .5})));
  const [title, setTitle] = useState('');
  const [color, setColor] = useState('#152239');
  const [ink, setInk] = useState('#f0cf95');
  const [width, setWidth] = useState('');
  const [height, setHeight] = useState('');
  const [result, setResult] = useState(null);
  const [approved, setApproved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const stripUrl = useObjectUrl(strip);

  const selected = products[product];
  const wholeStrip = product === 'strip' && captures.length === 0;
  function change(setter, value) {
    setter(value);
    setResult(null);
    setApproved(false);
    setError('');
  }
  async function loadSession() {
    setBusy(true);
    change(setStrip, null);
    setCaptures([]);
    setSlots([0, 1, 2]);
    try {
      const session = gallery.sessions.find(item => item.id === sessionId);
      const toFile = async mediaId => {
        const blob = await api.blob(`${base}/layout-sessions/${session.id}/files/${mediaId}`);
        return new File([blob], gallery.media.find(item => item.id === mediaId)?.filename || 'Photo', {type:blob.type});
      };
      const originals = session.assets.filter(asset=>asset.kind==='ORIGINAL' && !asset.branded && asset.media_id!==session.anchor_media_id);
      const captures = [];
      const strip = await toFile(session.anchor_media_id);
      for (const asset of originals.slice(0,12)) captures.push(await toFile(asset.media_id));
      setStrip(strip);
      setCaptures(captures);
    } catch (error) { setError(error.message); }
    finally { setBusy(false); }
  }
  async function generate(event) {
    event.preventDefault();
    setResult(null);
    setApproved(false);
    setError('');
    const files = wholeStrip ? [strip] : slots.slice(0, selected.slots).map(slot => captures[slot]);
    const w = Number(width), h = Number(height);
    if (((!selected.digital || product !== 'edited-photo') && !strip) || files.some(file => !file) || new Set(files).size !== files.length) {
      setError('Choose a booth strip and a different matching capture for every photo slot.');
      return;
    }
    if (!selected.digital && (!Number.isInteger(w) || !Number.isInteger(h) || Math.min(w,h) < 100 || Math.max(w,h) > 6000 || w*h > 16_000_000)) {
      setError('Enter verified production pixel dimensions within the supported print range.');
      return;
    }
    setBusy(true);
    try {
      const proofs = [];
      if (selected.digital) {
        if (product !== 'edited-strip') proofs.push({ name:'Unbranded photo', suffix:'photo', blob:await renderSingle(files[0]) });
        if (product !== 'edited-photo') proofs.push({ name:'Branded strip', suffix:'strip', blob:await renderSingle(strip) });
      } else {
        const front = await renderProof({ files, artwork:wholeStrip ? null : artwork,
          title:wholeStrip ? '' : title, color, ink, width:w, height:h, portrait:selected.portrait,
          crops, wholeStrip, columns:selected.columns });
        proofs.push({ name:product === 'postcard' ? 'Postcard front' : selected.label, suffix:'front', blob:front });
        if (product === 'postcard') {
          if (!back) throw new Error('Choose the postcard back artwork for the two-sided proof.');
          proofs.push({ name:'Postcard back', suffix:'back', blob:await renderSingle(back,{width:w,height:h}) });
        }
      }
      setResult(proofs);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  return <section className="panel keepsakes-layout-proof">
    <KeepsakesEventLayouts base={base} captures={captures}/>
    <h2>Keepsakes Layout Proof</h2>
    <p>Choose one booth strip and its matching photos. These files stay in this browser session.</p>
    <div className="keepsakes-layout-columns">
      <form onSubmit={generate}>
        <fieldset disabled={busy}>
          {sessionError && <p role="status">Saved sessions unavailable. You can use local files below.</p>}
          {!!gallery?.sessions?.length && <>
            <label>Saved gallery session<select value={sessionId} onChange={event=>setSessionId(event.target.value)}>
              <option value="">Choose a session</option>
              {gallery.sessions.map(session=><option key={session.id} value={session.id}>
                {gallery.media.find(item=>item.id===session.anchor_media_id)?.filename || session.source_ref || 'Photo session'}
              </option>)}
            </select></label>
            <button type="button" disabled={!sessionId} onClick={loadSession}>Load session photos</button>
          </>}
          <label>Original booth strip<input type="file" accept="image/jpeg,image/png,image/webp"
            onChange={event=>change(setStrip,event.target.files[0] || null)}/></label>
          {strip && <small>Loaded strip · {strip.name}</small>}
          <label>Individual captures from this session<input type="file" multiple accept="image/jpeg,image/png,image/webp"
            onChange={event=>change(setCaptures,Array.from(event.target.files).slice(0,12))}/></label>
          {!!captures.length && <small>{captures.length} matching captures loaded</small>}
          <label>Product<select value={product} onChange={event=>{
            change(setProduct,event.target.value);
            setWidth('');
            setHeight('');
          }}>{Object.entries(products).map(([key,value])=><option key={key} value={key}>{value.label}</option>)}</select></label>
          {wholeStrip && <small>The original strip will be fitted whole.</small>}
          {!wholeStrip && <>
            {!selected.digital && <>
            <label>Event artwork background<input type="file" accept="image/jpeg,image/png,image/webp"
              onChange={event=>change(setArtwork,event.target.files[0] || null)}/></label>
            <label>Event title<input value={title} maxLength={60} onChange={event=>change(setTitle,event.target.value)}/></label>
            <div className="keepsakes-layout-fields">
              <label>Background<input type="color" value={color} onChange={event=>change(setColor,event.target.value)}/></label>
              <label>Title color<input type="color" value={ink} onChange={event=>change(setInk,event.target.value)}/></label>
            </div>
            </>}
            {product === 'postcard' && <label>Postcard back artwork<input type="file" accept="image/jpeg,image/png,image/webp"
              onChange={event=>change(setBack,event.target.files[0] || null)}/></label>}
            {Array.from({length:selected.slots},(_,index)=><div className="keepsakes-layout-slot" key={index}>
              <label>Photo slot {index+1}<select value={slots[index]} onChange={event=>change(setSlots,slots.map((slot,i)=>i===index ? Number(event.target.value) : slot))}>
                <option value={-1}>Choose a capture</option>
                {captures.map((file,i)=><option value={i} key={i}>{file.name}</option>)}
              </select></label>
              {!selected.digital && ['x','y'].map(axis=><label key={axis}>{axis==='x'?'Horizontal crop':'Vertical crop'}
                <input type="range" min="0" max="1" step=".05" value={crops[index][axis]} onChange={event=>change(setCrops,crops.map((crop,i)=>i===index ? {...crop,[axis]:Number(event.target.value)} : crop))}/>
              </label>)}
            </div>)}
          </>}
          {!selected.digital && <div className="keepsakes-layout-fields">
            <label>Print width in pixels<input required type="number" min="100" max="6000" value={width} onChange={event=>change(setWidth,event.target.value)}/></label>
            <label>Print height in pixels<input required type="number" min="100" max="6000" value={height} onChange={event=>change(setHeight,event.target.value)}/></label>
          </div>}
          <button className="primary-action" type="submit">{busy?'Rendering…':'Generate proof'}</button>
        </fieldset>
      </form>
      <div>
        {error && <p role="alert">{error}</p>}
        <div className="keepsakes-layout-fields">
          {stripUrl && <figure><img src={stripUrl} alt="Original booth strip"/><figcaption>Original booth strip</figcaption></figure>}
          {result?.map(proof=><ProofFile key={proof.suffix} proof={proof} product={product} approved={approved}/>)}
        </div>
        {!!result && !approved && <button className="primary-action" type="button"
          onClick={()=>setApproved(true)}>Approve proof</button>}
      </div>
    </div>
  </section>;
}

function ProofFile({ proof, product, approved }) {
  const url = useObjectUrl(proof.blob);
  return <figure>
    {url && <img src={url} alt={`${proof.name} proof`}/>}
    <figcaption>{proof.name} proof</figcaption>
    {approved && url && <a className="primary-action" href={url} download={`lola-${product}-${proof.suffix}.png`}>
      Download {proof.name.toLowerCase()}
    </a>}
  </figure>;
}
