import {BuildWiseCMS} from './online-cms.mjs';
export {BuildWiseCMS};
const styles=['/visual-refinement.css','/projects.css','/analytics.js','/analytics.css','/language.js','/site-enhancements.js','/site-client.js','/favicon.svg'];
const adminRoutes=new Set(['/admin','/admin/','/admin.html','/admin/index.html']);
const notFound=()=>new Response('Page not found',{status:404,headers:{'Content-Type':'text/plain; charset=utf-8'}});
function protect(response,{admin=false,dynamic=false,head=false}={}){
 const headers=new Headers(response.headers);
 headers.set('X-Content-Type-Options','nosniff');headers.set('Referrer-Policy','strict-origin-when-cross-origin');headers.set('X-Frame-Options','SAMEORIGIN');headers.set('Permissions-Policy','camera=(), microphone=(), geolocation=()');
 if(dynamic||admin)headers.set('Cache-Control','no-store');
 if(admin){headers.set('X-Robots-Tag','noindex, nofollow');headers.set('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: https:; frame-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'");}
 return new Response(head?null:response.body,{status:response.status,statusText:response.statusText,headers});
}
export default {
 async fetch(request,env){
  const url=new URL(request.url),route=url.pathname,head=request.method==='HEAD';
  const cms=()=>env.CMS.get(env.CMS.idFromName('buildwise-main'));
  if(adminRoutes.has(route)||['/admin/admin.js','/admin/admin.css'].includes(route)||styles.includes(route)){
   if(!['GET','HEAD'].includes(request.method))return new Response('Method not allowed',{status:405});
   if(adminRoutes.has(route))url.pathname='/admin/index.html';url.search='';
   return protect(await env.ASSETS.fetch(new Request(url,{method:request.method,headers:request.headers})),{admin:adminRoutes.has(route),head});
  }
  if(/^\/media\/[a-f0-9]+\.(png|jpg|webp)$/.test(route)){
   if(!['GET','HEAD'].includes(request.method))return new Response('Method not allowed',{status:405});
   const saved=await cms().fetch(request);
   const response=saved.status===404?await env.ASSETS.fetch(request):saved;
   return protect(response,{head});
  }
  if(route==='/'||/^\/index(?:-zh|-fr|-es|-ar)?\.html$/.test(route)||route==='/projects'||route.startsWith('/projects/')||['/privacy','/service-terms','/preview','/sitemap.xml','/robots.txt'].includes(route)||route.startsWith('/api/'))return protect(await cms().fetch(request),{dynamic:true,head});
  return protect(notFound(),{head});
 }
};
