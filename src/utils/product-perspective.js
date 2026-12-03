import {printTexture} from './keepsakes-preview.js';
function solve(a,b){for(let i=0;i<b.length;i++){let pivot=i;for(let j=i+1;j<b.length;j++)if(Math.abs(a[j][i])>Math.abs(a[pivot][i]))pivot=j;[a[i],a[pivot]]=[a[pivot],a[i]];[b[i],b[pivot]]=[b[pivot],b[i]];const divisor=a[i][i];if(Math.abs(divisor)<1e-10)throw Error('Invalid preview geometry');for(let k=i;k<b.length;k++)a[i][k]/=divisor;b[i]/=divisor;for(let j=0;j<b.length;j++)if(j!==i){const m=a[j][i];for(let k=i;k<b.length;k++)a[j][k]-=m*a[i][k];b[j]-=m*b[i];}}return b;}
function projection(quad){const a=[],b=[];[[0,0],[1,0],[1,1],[0,1]].forEach(([u,v],i)=>{const [x,y]=quad[i];a.push([u,v,1,0,0,0,-x*u,-x*v],[0,0,0,u,v,1,-y*u,-y*v]);b.push(x,y);});const h=solve(a,b);return(u,v)=>{const d=h[6]*u+h[7]*v+1;return[(h[0]*u+h[1]*v+h[2])/d,(h[3]*u+h[4]*v+h[5])/d];};}
function triangle(ctx,image,s,d){const [p,q,r]=s,[a,b,c]=d,det=p[0]*(q[1]-r[1])+q[0]*(r[1]-p[1])+r[0]*(p[1]-q[1]);const coef=(i)=>[(a[i]*(q[1]-r[1])+b[i]*(r[1]-p[1])+c[i]*(p[1]-q[1]))/det,(a[i]*(r[0]-q[0])+b[i]*(p[0]-r[0])+c[i]*(q[0]-p[0]))/det,(a[i]*(q[0]*r[1]-r[0]*q[1])+b[i]*(r[0]*p[1]-p[0]*r[1])+c[i]*(p[0]*q[1]-q[0]*p[1]))/det];const x=coef(0),y=coef(1);ctx.save();ctx.beginPath();const center=[(a[0]+b[0]+c[0])/3,(a[1]+b[1]+c[1])/3];const expanded=[a,b,c].map(p=>{const dx=p[0]-center[0],dy=p[1]-center[1],length=Math.hypot(dx,dy);return [p[0]+dx/length*1.25,p[1]+dy/length*1.25];});ctx.moveTo(...expanded[0]);ctx.lineTo(...expanded[1]);ctx.lineTo(...expanded[2]);ctx.closePath();ctx.clip();ctx.transform(x[0],y[0],x[1],y[1],x[2],y[2]);ctx.drawImage(image,0,0);ctx.restore();}
export function drawPersonalizedSurface(ctx,image,quad,template,crop={},textureFactory=printTexture){
 const project=projection(quad),texture=textureFactory(image,{widthPx:1000,heightPx:1000/template.physicalAspectRatio},crop),n=10;
 ctx.save();const inset=template.cornerTabs||0;const mask=inset?[[inset,0],[1-inset,0],[1,inset],[1,1-inset],[1-inset,1],[inset,1],[0,1-inset],[0,inset]]:[[0,0],[1,0],[1,1],[0,1]];
 ctx.beginPath();mask.forEach(([u,v],i)=>{const p=project(u,v);i?ctx.lineTo(...p):ctx.moveTo(...p);});ctx.closePath();ctx.clip();
 for(let row=0;row<n;row++)for(let col=0;col<n;col++){const uv=[[col/n,row/n],[(col+1)/n,row/n],[(col+1)/n,(row+1)/n],[col/n,(row+1)/n]],source=uv.map(([u,v])=>[u*texture.width,v*texture.height]),dest=uv.map(p=>project(...p));triangle(ctx,texture,[source[0],source[1],source[2]],[dest[0],dest[1],dest[2]]);triangle(ctx,texture,[source[0],source[2],source[3]],[dest[0],dest[2],dest[3]]);}
 if(/ACRYLIC|CLEAR/.test(template.material)){const xs=quad.map(p=>p[0]),ys=quad.map(p=>p[1]),x=Math.min(...xs),y=Math.min(...ys),w=Math.max(...xs)-x,h=Math.max(...ys)-y,g=ctx.createLinearGradient(x,y,x+w,y+h);g.addColorStop(0,'#ffffff32');g.addColorStop(.4,'#ffffff00');g.addColorStop(.84,'#ffffff00');g.addColorStop(1,'#ffffff26');ctx.fillStyle=g;ctx.fillRect(x,y,w,h);}
 ctx.restore();
}
export function previewResolution(asset,spec,crop={}){if(!spec?.widthPx||!spec?.heightPx||!spec?.dpi)return null;const w=asset?.width||0,h=asset?.height||0,zoom=crop.fit==='cover'?(crop.zoom||1):1;const dpi=Math.min(w/(spec.widthPx/spec.dpi),h/(spec.heightPx/spec.dpi))/zoom;return {dpi:Math.round(dpi),low:dpi<150,missing:!w||!h};}

// Shrink the photographed product along one axis and preserve the surrounding
// scene. The keychain ring above the insert stays at its photographed size.
export function drawEventProductPhoto(ctx, background, artwork, template, { square = false } = {}) {
  const side = 1254;
  const quad = template.quads[0];
  const ratio = square ? 1 : artwork.width / artwork.height;
  const horizontal = ratio < template.physicalAspectRatio;
  const axis = horizontal ? 0 : 1;
  const scale = horizontal ? ratio / template.physicalAspectRatio : template.physicalAspectRatio / ratio;
  if (!square) {
    // Use a continuous photographic surface without seams across the frame or acrylic edges.
    const width = horizontal ? side * scale : side;
    const height = horizontal ? side : side * scale;
    const left = (side - width) / 2;
    const top = (side - height) / 2;
    ctx.fillStyle = '#f4eee5';
    ctx.fillRect(0, 0, side, side);
    ctx.drawImage(background, left, top, width, height);
    const fitted = quad.map(([x,y]) => [left + x * width / side, top + y * height / side]);
    drawPersonalizedSurface(ctx, artwork, fitted, { ...template, physicalAspectRatio:ratio, cornerTabs:0 }, { fit:'contain' });
    return fitted;
  }
  const low = Math.min(...quad.map(point => point[axis]));
  const high = Math.max(...quad.map(point => point[axis]));
  const middle = (high - low) * scale;
  const shift = (high - low - middle) / 2;
  const sourceSizes = [low, high - low, side - high];
  const targetSizes = [low + shift, middle, side - high + shift];
  let source = 0, target = 0;
  for (let i = 0; i < sourceSizes.length; i++) {
    const from = sourceSizes[i], to = targetSizes[i];
    if (from > 0 && to > 0) {
      if (horizontal) ctx.drawImage(background, source / side * background.width, 0,
        from / side * background.width, background.height, target, 0, to, side);
      else ctx.drawImage(background, 0, source / side * background.height,
        background.width, from / side * background.height, 0, target, side, to);
    }
    source += from;
    target += to;
  }
  const fitted = quad.map(point => {
    const next = [...point];
    next[axis] = low + shift + (point[axis] - low) * scale;
    return next;
  });
  drawPersonalizedSurface(ctx, artwork, fitted, { ...template, physicalAspectRatio:ratio, cornerTabs:0 }, { fit:'contain' });
  return fitted;
}
