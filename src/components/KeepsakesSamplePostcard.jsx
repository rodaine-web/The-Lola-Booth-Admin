import {useEffect,useState} from 'react';
import {AddressFields} from './KeepsakesRetail.jsx';
import {POSTCARD_COLORS,POSTCARD_EDITOR_FONTS,DEFAULT_MESSAGE_FONT,DEFAULT_MESSAGE_COLOR} from '../../shared/postcard-message-styles.js';
import {keepsakesAddress} from '../../shared/keepsakes.js';

const MESSAGE_LIMIT = 600;

export default function KeepsakesSamplePostcard({sampleId,retailImage,onBack,onAdd}){
 const [design,setDesign]=useState({message:'',messageFont:DEFAULT_MESSAGE_FONT,messageColor:DEFAULT_MESSAGE_COLOR,postcardArtworkColor:'#111111'});
 const [proof,setProof]=useState(null);
 const [step,setStep]=useState('design');
 const [quantity,setQuantity]=useState(1);
 const [sender,setSender]=useState({});
 const [recipients,setRecipients]=useState([{}]);
 const [error,setError]=useState('');
 const proofKey=JSON.stringify(design);
 useEffect(()=>{
  let active=true,url;
  const timer=setTimeout(()=>{
   retailImage(`event-samples/${sampleId}/postcard-back`,JSON.parse(proofKey)).then(src=>{
    if(!active){URL.revokeObjectURL(src);return;}
    url=src;setProof({key:proofKey,sampleId,src});
   }).catch(error=>{if(active)setProof({key:proofKey,sampleId,error:error.message});});
  },225);
  return()=>{active=false;clearTimeout(timer);if(url)URL.revokeObjectURL(url);};
 },[sampleId,proofKey,retailImage]);
 const current=proof?.key===proofKey&&proof.sampleId===sampleId?proof:null;
 function submit(event){
  event.preventDefault();
  const from=keepsakesAddress.safeParse(sender);
  const to=recipients.slice(0,quantity).map(address=>keepsakesAddress.safeParse(address));
  if(!from.success||to.some(address=>!address.success)){
   setError('Check each name, street address, city, two-letter state, and ZIP code.');return;
  }
  if(current?.src)onAdd({design,returnAddress:from.data,recipients:to.map(address=>address.data)});
 }
 return <>
  <h4>Postcard back</h4>
  <div className="event-postcard-sheet">
   {current?.src?<img src={current.src} alt="Configured postcard back with your message"/>:
   <p role={current?.error?'alert':'status'}>{current?.error||'Preparing your postcard back…'}</p>}
  </div>
  {step==='design'?<>
   <label>Postcard artwork color <input type="color" value={design.postcardArtworkColor}
    onChange={e=>setDesign({...design,postcardArtworkColor:e.target.value})}/></label>
   <small>Changes the black artwork on the back. Choose a dark color for a readable QR code.</small>
   <label>Message<textarea value={design.message} maxLength={MESSAGE_LIMIT} aria-describedby="event-postcard-message-limit" onChange={e=>setDesign({...design,message:e.target.value})}/></label>
   <small id="event-postcard-message-limit">{design.message.length} / {MESSAGE_LIMIT} characters</small>
   <label>Font<select value={design.messageFont} onChange={e=>setDesign({...design,messageFont:e.target.value})}>
    {POSTCARD_EDITOR_FONTS.map(font=><option key={font.id} value={font.id}>{font.label}</option>)}
   </select></label>
   <label>Message color<select value={design.messageColor} onChange={e=>setDesign({...design,messageColor:e.target.value})}>
    {POSTCARD_COLORS.map(color=><option key={color.value} value={color.value}>{color.label}</option>)}
   </select></label>
   <button type="button" onClick={onBack}>Back to photos</button>{' '}
   <button type="button" className="shop-button" disabled={!current?.src} onClick={()=>setStep('addresses')}>Continue to addresses</button>
  </>:<form className="shop-configure" onSubmit={submit}>
   <label>Number of postcards<select value={quantity} onChange={e=>{
    const count=Number(e.target.value);setQuantity(count);
    setRecipients(rows=>Array.from({length:Math.max(rows.length,count)},(_,i)=>rows[i]||{}));
   }}>{Array.from({length:20},(_,i)=><option key={i+1}>{i+1}</option>)}</select></label>
   <AddressFields value={sender} onChange={setSender} label="Sender's address"/>
   {recipients.slice(0,quantity).map((address,index)=><AddressFields key={index} value={address} label={`Recipient ${index+1}`}
    onChange={next=>setRecipients(rows=>rows.map((row,i)=>i===index?next:row))}/>)}
   {error&&<p role="alert">{error}</p>}
   <button type="button" onClick={()=>setStep('design')}>Edit postcard back</button>{' '}
   <button className="shop-button" disabled={!current?.src}>Add postcards to preview cart</button>
  </form>}
 </>;
}
