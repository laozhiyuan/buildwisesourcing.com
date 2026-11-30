const locales = new Set(['en', 'zh-CN', 'fr', 'es', 'ar']);
const notFound = () => new Response('Page not found', {status:404,headers:{'Content-Type':'text/plain; charset=utf-8'}});

// Keep existing project/policy URLs, including their language query parameters.
export function assetPath(url) {
 const route=url.pathname.replace(/\/$/,'')||'/';
 const lang=url.searchParams.get('lang')||'en';
 if(route==='/projects'||/^\/projects\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(route)||['/privacy','/service-terms'].includes(route)) {
  if(!locales.has(lang))return null;
  return `/_pages/${lang}${route}.html`;
 }
 if(route==='/')return '/index.html';
 if(/^\/index(?:-zh|-fr|-es|-ar)?\.html$/.test(route))return route;
 if(['/visual-refinement.css','/projects.css','/language.js','/site-enhancements.js','/site-client.js','/favicon.svg','/robots.txt','/404.html'].includes(route))return route;
 if(/^\/media\/[a-f0-9]+\.(png|jpg|webp)$/.test(route))return route;
 return null;
}

export default {
 async fetch(request,env) {
  if(!['GET','HEAD'].includes(request.method))return new Response('Method not allowed',{status:405,headers:{Allow:'GET, HEAD'}});
  const url=new URL(request.url),file=assetPath(url);
  if(!file)return notFound();
  url.pathname=file;url.search='';
  const response=await env.ASSETS.fetch(new Request(url,{method:request.method,headers:request.headers}));
  const headers=new Headers(response.headers);
  headers.set('X-Content-Type-Options','nosniff');
  headers.set('Referrer-Policy','strict-origin-when-cross-origin');
  headers.set('X-Frame-Options','SAMEORIGIN');
  headers.set('Permissions-Policy','camera=(), microphone=(), geolocation=()');
  if(response.headers.get('Content-Type')?.includes('text/html'))headers.set('Cache-Control','public, max-age=0, must-revalidate');
  return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
 }
};
