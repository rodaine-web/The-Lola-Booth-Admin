// A photo's resize is its printed footprint; zoom changes the content inside it.
export function photoLayout(sw,sh,spec,c={}){
 const box=c.cropRect||{x:0,y:0,width:1,height:1};
 const source={left:Math.round((sw-1)*box.x),top:Math.round((sh-1)*box.y),width:Math.max(1,Math.floor(sw*box.width)),height:Math.max(1,Math.floor(sh*box.height))};
 source.width=Math.min(source.width,sw-source.left);source.height=Math.min(source.height,sh-source.top);
 const w=spec.widthPx,h=spec.heightPx,size=c.imageScale??1,x=c.positionX??c.x??.5,y=c.positionY??c.y??.5;
 let crop={...source},target;
 if(c.fit==='cover'){
  let cw=source.width,ch=cw/(w/h);if(ch>source.height){ch=source.height;cw=ch*w/h;}
  cw=Math.max(1,Math.floor(cw/(c.zoom||1)));ch=Math.max(1,Math.floor(ch/(c.zoom||1)));
  crop={left:source.left+Math.round((source.width-cw)*x),top:source.top+Math.round((source.height-ch)*y),width:cw,height:ch};
  const width=Math.max(1,Math.round(w*size)),height=Math.max(1,Math.round(h*size));target={left:Math.round((w-width)/2),top:Math.round((h-height)/2),width,height};
 }else{
  const inset=(spec.bleedPx||0)+(spec.safePx||0),safeWidth=w-2*inset,safeHeight=h-2*inset,scale=Math.min(safeWidth/source.width,safeHeight/source.height)*size;
  const width=Math.max(1,Math.round(source.width*scale)),height=Math.max(1,Math.round(source.height*scale));target={left:inset+Math.round((safeWidth-width)*x),top:inset+Math.round((safeHeight-height)*y),width,height};
 }
 return {crop,target};
}
export const photoSizeInches=(asset,spec,crop={})=>{if(!asset?.width||!asset?.height||!spec?.dpi)return null;const {target}=photoLayout(asset.width,asset.height,spec,crop);return {width:target.width/spec.dpi,height:target.height/spec.dpi};};
