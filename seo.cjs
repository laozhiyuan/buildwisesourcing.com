'use strict';
const resources=require('./critical-resources.json');
const origin='https://buildwisesourcing.com';
const homes={en:'index.html','zh-CN':'index-zh.html',fr:'index-fr.html',es:'index-es.html',ar:'index-ar.html'};
const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function routePath(route='/'){
 const path=new URL(route,origin).pathname.replace(/\/$/,'')||'/';
 if(path==='/'||Object.values(homes).some(file=>path==='/'+file))return '/';
 if(['/projects','/privacy','/service-terms'].includes(path)||/^\/projects\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(path))return path;
 throw Error('Unsupported public SEO route: '+path);
}
function variants(route='/'){
 const path=routePath(route);
 return Object.fromEntries(Object.keys(homes).map(lang=>[lang,path==='/'?origin+'/'+homes[lang]:origin+path+'?lang='+lang]));
}
function decorate(html,locale,route='/'){
 const urls=variants(route);if(!urls[locale])throw Error('Unsupported SEO language');
 html=html.replace(/<link\b[^>]*\brel=["'](?:alternate|canonical)["'][^>]*>/gi,'');
 const tags=`<link rel="canonical" href="${escape(urls[locale])}">`+Object.entries(urls).map(([lang,href])=>`<link rel="alternate" hreflang="${lang}" href="${escape(href)}">`).join('')+`<link rel="alternate" hreflang="x-default" href="${escape(urls.en)}">`;
 html=html.replace('</head>',tags+'</head>');
 // Native text includes visible labels and subtitles for assistive technology.
 html=html.replace(/<a\b(?=[^>]*\bclass=["']brand["'])[^>]*>/g,tag=>tag.replace(/\saria-label=(?:"[^"]*"|'[^']*')/g,''));
 html=html.replace(/(<details\b[^>]*class=["']language-picker["'][^>]*>\s*<summary)\b([^>]*)>/g,(_,start,attributes)=>start+attributes.replace(/\saria-label=(?:"[^"]*"|'[^']*')/g,'')+'>');
 // No blocking network round trip for the small early language redirect.
 html=html.replace(/<script\b[^>]*\bsrc=["']\/?language\.js(?:\?[^"']*)?["'][^>]*>\s*<\/script>/g,'');
 if(!html.includes('data-buildwise-language')){
  const script=`<script data-buildwise-language>${resources.language.replace(/<\/script/gi,'<\\/script')}</script>`;
  if(/<meta\s+charset=["'][^"']+["']\s*\/?\s*>/i.test(html))html=html.replace(/(<meta\s+charset=["'][^"']+["']\s*\/?\s*>)/i,(_,charset)=>charset+script);
  else html=html.replace(/(<head\b[^>]*>)/i,(_,head)=>head+script);
 }
 return html;
}
function sitemap(projects){
 const routes=['/','/projects','/privacy','/service-terms'];
 for(const p of projects)if(p.published&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(p.slug))routes.push('/projects/'+p.slug);
 const entries=[...new Set(routes)].flatMap(route=>{
  const urls=variants(route);
  const alternates=Object.entries(urls).map(([lang,href])=>`<xhtml:link rel="alternate" hreflang="${lang}" href="${escape(href)}"/>`).join('')+`<xhtml:link rel="alternate" hreflang="x-default" href="${escape(urls.en)}"/>`;
  return Object.values(urls).map(href=>`<url><loc>${escape(href)}</loc>${alternates}</url>`);
 });
 return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">'+entries.join('')+'</urlset>';
}
function robots(){return 'User-agent: *\nDisallow: /admin\nDisallow: /api/\nDisallow: /preview\n\nSitemap: '+origin+'/sitemap.xml\n';}
module.exports={origin,homes,decorate,variants,sitemap,robots};
