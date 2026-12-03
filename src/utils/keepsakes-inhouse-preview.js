// Orientation-correct layout illustrations. Marketing cards retain approved photography.
export function drawInHousePreview(c,texture,key){
 const side=1254,ratio=texture.width/texture.height;
 const keychain=key==='keychain';
 const w=keychain?650:Math.min(820,820*ratio),h=keychain?w:w/ratio;
 const x=(side-w)/2,y=(side-h)/2+(keychain?88:0);
 const backdrop=c.createLinearGradient(0,0,side,side);backdrop.addColorStop(0,'#f8f3eb');backdrop.addColorStop(1,'#e9dfd1');c.fillStyle=backdrop;c.fillRect(0,0,side,side);
 c.save();c.shadowColor='#332a2240';c.shadowBlur=30;c.shadowOffsetY=22;
 const acrylic=key==='acrylic-display'||key==='premium-acrylic';
 const metal=key==='metal-print';
 const border=key==='framed-photo'?78:key==='jacketed-print'?30:acrylic?42:metal?7:12;
 c.fillStyle=key==='framed-photo'?'#b49354':key==='magnet'?'#34332e':key==='keychain'?'#d0ccc4':metal?'#9da4ab':'#faf7ee';c.fillRect(x-border,y-border,w+border*2,h+border*2);c.restore();
 if(key==='framed-photo'){const rail=c.createLinearGradient(x-78,y-78,x+w+78,y+h+78);rail.addColorStop(0,'#b7985c');rail.addColorStop(.16,'#eee0b7');rail.addColorStop(.45,'#9c7e43');rail.addColorStop(.7,'#dbc998');rail.addColorStop(1,'#ac8c50');c.fillStyle=rail;c.fillRect(x-78,y-78,w+156,h+156);c.fillStyle='#fffdfa';c.fillRect(x-32,y-32,w+64,h+64);}
 if(key==='jacketed-print'){
  const flap=Math.min(x-border, w*.48);
  const cover=c.createLinearGradient(x-border-flap,y,x-border,y);
  cover.addColorStop(0,'#e9ddc8');cover.addColorStop(.93,'#f7efe0');cover.addColorStop(1,'#c6b594');
  c.fillStyle=cover;c.fillRect(x-border-flap,y-border,flap,h+border*2);
 }
 c.fillStyle='#fff';c.fillRect(x,y,w,h);
 if(keychain){
  const width=Math.min(w,w*ratio),height=width/ratio;
  c.drawImage(texture,x+(w-width)/2,y+(h-height)/2,width,height);
 }else c.drawImage(texture,x,y,w,h);
 if(key==='premium-acrylic'||metal){
  const sheen=c.createLinearGradient(x,y,x+w,y+h);
  sheen.addColorStop(0,'#ffffff40');sheen.addColorStop(.48,'#ffffff00');sheen.addColorStop(1,'#ffffff21');
  c.fillStyle=sheen;c.fillRect(x,y,w,h);
 }
 if(acrylic){c.strokeStyle='#ffffffb8';c.lineWidth=12;c.strokeRect(x-32,y-32,w+64,h+64);c.strokeStyle='#aeb6b28c';c.lineWidth=3;c.strokeRect(x-41,y-41,w+82,h+82);if(key==='acrylic-display')for(const [a,b]of [[x-22,y-22],[x+w+22,y-22],[x-22,y+h+22],[x+w+22,y+h+22]]){c.beginPath();c.arc(a,b,8,0,Math.PI*2);c.fillStyle='#d2d4ce';c.fill();}}
 if(key==='jacketed-print'){c.fillStyle='#eee8dc';for(const [a,b,dx,dy]of [[x,y,1,1],[x+w,y,-1,1],[x,y+h,1,-1],[x+w,y+h,-1,-1]]){c.beginPath();c.moveTo(a,b);c.lineTo(a+dx*45,b);c.lineTo(a,b+dy*45);c.closePath();c.fill();}}
 if(keychain){
  const edge=c.createLinearGradient(x-26,y-26,x+w+26,y+h+26);
  edge.addColorStop(0,'#ffffff');edge.addColorStop(.45,'#b5b1ac');edge.addColorStop(.7,'#fdfbf6');edge.addColorStop(1,'#88827a');
  c.beginPath();c.roundRect(x-18,y-18,w+36,h+36,34);c.lineWidth=28;c.strokeStyle=edge;c.stroke();
  c.beginPath();c.roundRect(x-7,y-7,w+14,h+14,16);c.lineWidth=4;c.strokeStyle='#ffffffce';c.stroke();
  const chrome=c.createLinearGradient(side/2-80,y-205,side/2+80,y-25);
  chrome.addColorStop(0,'#55504a');chrome.addColorStop(.28,'#faf6ed');chrome.addColorStop(.58,'#7a746d');chrome.addColorStop(.78,'#fffdf6');chrome.addColorStop(1,'#554c43');
  c.strokeStyle=chrome;c.lineWidth=16;
  c.beginPath();c.ellipse(side/2,y-124,83,78,0,0,Math.PI*2);c.stroke();
  c.beginPath();c.ellipse(side/2,y-29,22,34,.18,0,Math.PI*2);c.stroke();
 }
 return {left:x,top:y,width:w,height:h};
}
