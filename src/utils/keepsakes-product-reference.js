import { drawPersonalizedSurface } from './product-perspective.js';

// Coordinates are measured on the supplied photos. The silhouettes exclude
// the screenshot controls and isolate the physical product being personalized.
const surfaces = {
  keychain: {
    square: {
      silhouette: [[154,154],[159,133],[159,92],[169,92],[201,126],[229,122],[311,101],[341,105],[364,145],[431,298],[435,336],[420,363],[230,437],[194,436],[177,414],[86,244],[81,226],[93,197],[144,177]], bounds:[[43,3],[435,437]],
      quad: [[111,216],[308,127],[404,316],[204,405]], ratio:1, material:'CLEAR_ACRYLIC'
    }
  },
  magnet: {
    portrait: {
      silhouette: [[37,302],[152,112],[168,104],[278,182],[287,194],[281,209],[164,377],[151,383],[37,308]],
      quad: [[155,120],[274,196],[151,368],[42,302]], ratio:2/3, material:'CLEAR_INSERT'
    }
  },
  'jacketed-print': {
    landscape: {
      silhouette: [[7,382],[51,242],[225,236],[268,378],[101,400]],
      quad: [[75,260],[212,253],[253,358],[111,374]], ratio:1.5, material:'PAPER'
    },
    portrait: {
      silhouette: [[263,163],[433,162],[435,398],[317,396],[266,411]],
      quad: [[315,174],[423,173],[424,383],[322,385]], ratio:2/3, material:'PAPER'
    }
  },
  'framed-photo': {
    portrait: {
      silhouette: [[119,99],[319,83],[355,357],[160,396],[131,327],[130,282],[142,272]],
      quad: [[144,120],[300,106],[330,336],[168,365]], ratio:2/3, material:'FRAMED_PAPER'
    }
  },
  'acrylic-display': {
    landscape: {
      silhouette: [[63,168],[85,155],[307,174],[320,187],[320,346],[302,359],[65,331]],
      quad: [[72,171],[294,187],[294,347],[72,327]], ratio:1.5, material:'CLEAR_ACRYLIC'
    }
  },
  'premium-acrylic': {
    portrait: {
      silhouette: [[62,68],[346,49],[384,57],[389,481],[96,531],[71,518]],
      quad: [[76,79],[360,64],[375,480],[84,515]], ratio:2/3, material:'UV_ACRYLIC'
    },
    landscape: {
      silhouette: [[470,194],[853,167],[897,173],[897,479],[504,533],[473,513]],
      quad: [[482,202],[893,176],[892,478],[492,524]], ratio:1.5, material:'UV_ACRYLIC'
    }
  },
  'metal-print': {
    portrait: {
      silhouette: [[67,13],[530,5],[622,542],[614,554],[149,617],[144,608]],
      quad: [[73,18],[529,8],[616,547],[152,612]], ratio:2/3, material:'METAL_PANEL'
    }
  }
};

export function productReference(key) {
  return Object.hasOwn(surfaces,key) ? `/brand/keepsakes-product-references/${key}.webp` : null;
}

export function drawProductReference(ctx, photo, artwork, key) {
  const choices = surfaces[key];
  const ratio = artwork.width / artwork.height;
  const orientation = key === 'keychain' ? 'square' : ratio >= 1 ? 'landscape' : 'portrait';
  const surface = choices[orientation] || Object.values(choices)[0];
  // When a single product photograph was supplied, adapt its face to the
  // selected insert orientation. Keep the supplied silhouette and materials.
  const native = choices[orientation] || orientation === 'square';
  const scaleX = native ? 1 : Math.min(1, ratio / surface.ratio);
  const scaleY = native ? 1 : Math.min(1, surface.ratio / ratio);
  const bounds = surface.bounds || surface.silhouette;
  const xs = bounds.map(([x]) => x), ys = bounds.map(([,y]) => y);
  const x = Math.min(...xs), y = Math.min(...ys);
  const w = (Math.max(...xs) - x) * scaleX, h = (Math.max(...ys) - y) * scaleY;
  const scale = Math.min(1010/w,1010/h);
  const dx = (1254-w*scale)/2, dy = (1254-h*scale)/2;
  const project = ([px,py]) => [dx+(px-x)*scaleX*scale,dy+(py-y)*scaleY*scale];
  const background = ctx.createLinearGradient(0,0,1254,1254);
  background.addColorStop(0,'#faf7f4');background.addColorStop(1,'#eae1d8');
  ctx.fillStyle=background;ctx.fillRect(0,0,1254,1254);
  const paintPhoto = () => ctx.drawImage(photo,dx-x*scaleX*scale,dy-y*scaleY*scale,photo.width*scaleX*scale,photo.height*scaleY*scale);
  if (key === 'keychain') {
    const [ringX,ringY] = project([126,81]);
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(ringX,ringY,82*scale,78*scale,0,0,Math.PI*2);
    ctx.moveTo(ringX+72*scale,ringY);
    ctx.ellipse(ringX,ringY,72*scale,68*scale,0,0,Math.PI*2);
    ctx.clip('evenodd');
    paintPhoto();
    ctx.restore();
  }
  ctx.save();
  ctx.beginPath();
  surface.silhouette.map(project).forEach(([px,py],index) => index ? ctx.lineTo(px,py) : ctx.moveTo(px,py));
  ctx.closePath();
  ctx.shadowColor='#30251946';ctx.shadowBlur=25;ctx.shadowOffsetY=16;
  ctx.fillStyle='#e7ddd3';ctx.fill();
  ctx.shadowColor='transparent';
  ctx.clip();
  paintPhoto();
  // Corner controls overlap the extreme right edge of the supplied portrait
  // jacket screenshot; artwork projection covers its print face.
  drawPersonalizedSurface(ctx,artwork,surface.quad.map(project),
    {physicalAspectRatio:orientation==='square'?1:ratio,material:surface.material}, {fit:'contain'});
  ctx.restore();
}
