import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {KEEPSAKES_CORE_PRODUCTS} from '../shared/keepsakes-core-catalogue.js';

const origin='https://shop.thelolabooth.com';
const directory='dist/shop-discovery';
const products=KEEPSAKES_CORE_PRODUCTS.map(product=>({
 key:product.key,path:'/shop/products/'+product.key,title:product.title,description:product.description
}));
const pages=[
 {key:'home',path:'/shop',title:'The Lola Keepsakes',description:'Shop personalized photo keepsakes and professionally edited digital photos from The Lola Booth.'},
 {key:'collection',path:'/shop/collection',title:'Keepsake Collections',description:'Browse digital, everyday and premium photo keepsakes from The Lola Booth.'},
 ...products
];
const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const shell=await readFile('dist/index.html','utf8');
const productLinks=products.map(page=>`<li><a href="${page.path}">${escape(page.title)}</a></li>`).join('');
await mkdir(directory,{recursive:true});
await Promise.all(pages.map(page=>{
 const title=page.key==='home'?page.title:`${page.title} | The Lola Keepsakes`;
 const url=origin+page.path;
 const metadata=`<title>${escape(title)}</title>
 <meta name="description" content="${escape(page.description)}">
 <link rel="canonical" href="${url}">
 <meta property="og:title" content="${escape(title)}">
 <meta property="og:description" content="${escape(page.description)}">
 <meta property="og:url" content="${url}">`;
 const fallback=`<main><h1>${escape(page.title)}</h1><p>${escape(page.description)}</p>${page.path.includes('/products/')?'<a href="/shop/collection">Browse Keepsakes</a>':`<ul>${productLinks}</ul>`}</main>`;
 const html=shell.replace(/<meta name="robots"[^>]*>/,'').replace(/<title>[^<]*<\/title>/,metadata)
  .replace('<div id="root"></div>',`<div id="root">${fallback}</div>`);
 return writeFile(`${directory}/${page.key}.html`,html);
}));
await Promise.all([
 writeFile(`${directory}/robots.txt`,`User-agent: *\nSitemap: ${origin}/sitemap.xml\n`),
 writeFile(`${directory}/private-robots.txt`,'User-agent: *\nDisallow: /\n'),
 writeFile(`${directory}/sitemap.xml`,`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map(page=>`  <url><loc>${origin+page.path}</loc></url>`).join('\n')}\n</urlset>\n`)
]);
