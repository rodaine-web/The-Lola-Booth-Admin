import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import sharp from 'sharp';
import {AppError} from '../utils/errors.js';
import {STANDARD_POSTCARD_SHA256} from '../../../shared/postcard-template.js';

export async function standardPostcardBack(){
 const bytes=await fs.readFile(new URL('../assets/keepsakes/lola-postcard-back-v2.png',import.meta.url));
 if(crypto.createHash('sha256').update(bytes).digest('hex')!==STANDARD_POSTCARD_SHA256)throw new AppError('The approved postcard template changed.',503,'KEEPSAKES_TEMPLATE_INTEGRITY');
 return bytes;
}

export async function themeStandardPostcard(bytes,color='#111111'){
 if(!/^#[0-9a-f]{6}$/i.test(color)||crypto.createHash('sha256').update(bytes).digest('hex')!==STANDARD_POSTCARD_SHA256)throw new AppError('Choose a valid color for the approved postcard back.',422,'KEEPSAKES_TEMPLATE_INVALID');
 const {data,info}=await sharp(bytes).removeAlpha().raw().toBuffer({resolveWithObject:true});
 const rgb=artworkInk(color);
 for(let y=0;y<info.height;y++)for(let x=0;x<info.width;x++){
  // This approved template is monochrome artwork on white paper. Tint every
  // ink pixel (rules, writing lines, branding, QR and waves), retaining the
  // original antialiasing. Blank mailing/quiet areas stay white. Personal notes
  // are composited later with their independently selected message color.
  const i=(y*info.width+x)*3,light=Math.max(0,Math.min(1,((data[i]+data[i+1]+data[i+2])/3-17)/238));
  for(let c=0;c<3;c++)data[i+c]=Math.round(255*light+rgb[c]*(1-light));
 }
 return sharp(data,{raw:info}).png().toBuffer();
}

function artworkInk(color){
 if(!/^#[0-9a-f]{6}$/i.test(color))throw new AppError('Choose a valid postcard artwork color.',422,'KEEPSAKES_TEMPLATE_INVALID');
 const rgb=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16));
 const linear=rgb.map(v=>{const c=v/255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4;}),luminance=.2126*linear[0]+.7152*linear[1]+.0722*linear[2];
 if(1.05/(luminance+.05)<3)throw new AppError('Choose a darker artwork color so the postcard QR code remains readable.',422,'KEEPSAKES_TEMPLATE_COLOR_CONTRAST');
 return rgb;
}

export async function themeEventPostcard(canvas,color){
 const rgb=artworkInk(color);
 const {data,info}=await canvas.toColourspace("srgb").raw().toBuffer({resolveWithObject:true});
 for(let i=0;i<data.length;i+=3){
  const low=Math.min(data[i],data[i+1],data[i+2]),high=Math.max(data[i],data[i+1],data[i+2]);
  // Tint neutral ink and its antialiased edges while preserving colored artwork and paper.
  if(high-low>8||low>=245)continue;
  const ink=1-(data[i]+data[i+1]+data[i+2])/765;
  for(let c=0;c<3;c++)data[i+c]=Math.round(data[i+c]+rgb[c]*ink);
 }
 return sharp(data,{raw:info}).png().toBuffer();
}
