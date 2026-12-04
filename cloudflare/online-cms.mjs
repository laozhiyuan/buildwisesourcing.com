import {DurableObject} from 'cloudflare:workers';
import {Buffer} from 'node:buffer';
import createProjects from '../projects.cjs';
import createRenderer from '../site-renderer.cjs';
import contactsModule from '../contacts.cjs';
import studio from '../studio-pages.cjs';
import analytics from '../analytics.cjs';
import seo from '../seo.cjs';
import initial from './initial-content.json';
import bootstrap from './bootstrap-auth.json';
import {templates,schemas} from './online-templates.mjs';

const LOCALES={en:'index.html','zh-CN':'index-zh.html',fr:'index-fr.html',es:'index-es.html',ar:'index-ar.html'};
const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const json=(status,value,headers={})=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',...headers}});
const error=(status,message)=>{const e=new Error(message);e.status=status;throw e;};
function text(value,max,required=false){if(typeof value!=='string'){if(required)error(400,'缺少必要信息。');return '';}const s=value.trim();if(s.length>max||(required&&!s))error(400,'字段为空或超出长度限制。');return s;}
async function body(request,max=1048576){
 if(!(request.headers.get('content-type')||'').startsWith('application/json'))error(415,'请使用 JSON 请求。');
 if(Number(request.headers.get('content-length'))>max)error(413,'提交内容过大。');
 const reader=request.body?.getReader();if(!reader)error(400,'缺少请求内容。');let size=0,chunks=[];
 try {while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>max){await reader.cancel();error(413,'提交内容过大。');}chunks.push(value);}}finally{reader.releaseLock();}
 const data=new Uint8Array(size);let offset=0;for(const chunk of chunks){data.set(chunk,offset);offset+=chunk.length;}
 try{const value=JSON.parse(new TextDecoder().decode(data));if(!value||typeof value!=='object'||Array.isArray(value))throw Error();return value;}catch{error(400,'无效的 JSON。');}
}
function validUrl(value,image=false){
 if(!value)return true;
 if(/^\/media\/[a-f0-9]+\.(png|jpg|webp)$/.test(value))return true;
 if(!image&&/^\/projects(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)?(?:\?lang=(?:en|zh-CN|ar|fr|es))?$/.test(value))return true;
 if(!image&&(/^#[a-z0-9_-]*$/i.test(value)||Object.values(LOCALES).some(f=>value===f||value.startsWith(f+'#'))))return true;
 try{const u=new URL(value);return image?u.protocol==='https:':['https:','http:','mailto:','tel:'].includes(u.protocol);}catch{return false;}
}
const randomHex=()=>Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('hex');
async function hashPassword(password,salt=randomHex().slice(0,32)){
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);
 const bits=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:Buffer.from(salt,'hex'),iterations:100000},key,256);
 return {algorithm:'PBKDF2-SHA256',iterations:100000,salt,hash:Buffer.from(bits).toString('hex')};
}
async function verifyPassword(password,auth){const actual=(await hashPassword(password,auth.salt)).hash;let difference=actual.length^auth.hash.length;for(let i=0;i<actual.length;i++)difference|=actual.charCodeAt(i)^auth.hash.charCodeAt(i);return difference===0;}
const csvCell=value=>{let s=String(value??'');if(/^[\s]*[=+@-]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};

// Synchronous SQLite adapter for the existing renderer and project editor.
class SqlDatabase {
 constructor(sql){this.sql=sql;}
 exec(query){return this.sql.exec(query);}
 prepare(query){const sql=this.sql;return {
  all:(...args)=>sql.exec(query,...args).toArray(),
  get:(...args)=>sql.exec(query,...args).toArray()[0],
  run:(...args)=>{sql.exec(query,...args);const info=sql.exec('SELECT last_insert_rowid() AS id, changes() AS count').one();return {lastInsertRowid:info.id,changes:info.count};}
 };}
}

export class BuildWiseCMS extends DurableObject {
 constructor(ctx,env){
  super(ctx,env);this.ctx=ctx;this.env=env;this.db=new SqlDatabase(ctx.storage.sql);this.sweepAt=0;
  this.tail=ctx.blockConcurrencyWhile(async()=>this.initialize());
  this.projects=createProjects({db:this.db,schemas,templates,LOCALES,esc,text,error,validUrl,body,getSetting:key=>this.getSetting(key),json:(res,status,value)=>res.response=json(status,value),readOnly:true});
  this.render=createRenderer({ROOT:'/',db:this.db,projects:this.projects,getSetting:key=>this.getSetting(key),templates});
 }
 initialize(){
  const statements=[
   'CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT NOT NULL)',
   'CREATE TABLE IF NOT EXISTS pages(locale TEXT PRIMARY KEY,draft TEXT NOT NULL,published TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,updated TEXT NOT NULL)',
   'CREATE TABLE IF NOT EXISTS projects(id INTEGER PRIMARY KEY,slug TEXT NOT NULL UNIQUE,content TEXT NOT NULL,cover TEXT NOT NULL DEFAULT \'\',gallery TEXT NOT NULL DEFAULT \'[]\',published INTEGER NOT NULL DEFAULT 0,position INTEGER NOT NULL DEFAULT 0,version INTEGER NOT NULL DEFAULT 1)',
   'CREATE TABLE IF NOT EXISTS revisions(id INTEGER PRIMARY KEY,locale TEXT NOT NULL,content TEXT NOT NULL,created TEXT NOT NULL)',
   'CREATE TABLE IF NOT EXISTS inquiries(id INTEGER PRIMARY KEY,name TEXT NOT NULL,email TEXT NOT NULL,company TEXT NOT NULL,country TEXT NOT NULL,requirements TEXT NOT NULL,locale TEXT NOT NULL,status TEXT NOT NULL DEFAULT \'new\',notes TEXT NOT NULL DEFAULT \'\',created TEXT NOT NULL,updated TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1)',
   'CREATE TABLE IF NOT EXISTS online_sessions(id TEXT PRIMARY KEY,username TEXT NOT NULL,csrf TEXT NOT NULL,expires INTEGER NOT NULL)',
   'CREATE TABLE IF NOT EXISTS online_limits(key TEXT PRIMARY KEY,count INTEGER NOT NULL,until INTEGER NOT NULL)',
   'CREATE TABLE IF NOT EXISTS online_media(id TEXT PRIMARY KEY,mime TEXT NOT NULL,size INTEGER NOT NULL,created TEXT NOT NULL)',
   'CREATE TABLE IF NOT EXISTS online_media_chunks(id TEXT NOT NULL,n INTEGER NOT NULL,bytes BLOB NOT NULL,PRIMARY KEY(id,n))'
  ];
  for(const query of statements)this.db.exec(query);
  if(!this.getSetting('onlineInitialized'))this.ctx.storage.transactionSync(()=>{
   for(const p of initial.pages)this.db.prepare('INSERT INTO pages(locale,draft,published,version,updated) VALUES(?,?,?,?,?)').run(p.locale,JSON.stringify(p.values),JSON.stringify(p.values),1,new Date().toISOString());
   for(const p of initial.projects)this.db.prepare('INSERT INTO projects(slug,content,cover,gallery,published,position,version) VALUES(?,?,?,?,?,?,1)').run(p.slug,JSON.stringify(p.content),p.cover,JSON.stringify(p.gallery),1,p.position);
   this.putSetting('appearance',initial.appearance);this.putSetting('contacts',initial.contacts);this.putSetting('homepageBanner',studio.bannerSettings(initial.homepageBanner));
   this.putSetting('onlineInitialized',{date:new Date().toISOString(),version:initial.version});
  });
 }
 getSetting(key){const r=this.db.prepare('SELECT value FROM settings WHERE key=?').get(key);return r?JSON.parse(r.value):null;}
 putSetting(key,value){this.db.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key,JSON.stringify(value));}
 limited(key,max,interval){const now=Date.now(),row=this.db.prepare('SELECT count,until FROM online_limits WHERE key=?').get(key);if(!row||row.until<now){this.db.prepare('INSERT INTO online_limits(key,count,until) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=1,until=excluded.until').run(key,now+interval);return false;}this.db.prepare('UPDATE online_limits SET count=count+1 WHERE key=?').run(key);return row.count+1>max;}
 session(request,mutation=false){
  const id=/(?:^|;\s*)bw_session=([a-f0-9]{64})(?:;|$)/.exec(request.headers.get('cookie')||'')?.[1];
  const s=id&&this.db.prepare('SELECT * FROM online_sessions WHERE id=?').get(id);
  if(!s||s.expires<Date.now())error(401,'请先登录后台。');
  if(mutation&&request.headers.get('x-csrf-token')!==s.csrf)error(403,'安全校验失败，请重新登录。');return s;
 }
 fetch(request){
  const result=this.tail.then(()=>this.handle(request)).catch(e=>{if(!e.status)console.error('CMS request failed',e.name,e.message);return json(e.status||500,{error:e.status?e.message:'服务器暂时无法处理请求，请稍后再试。'});});
  this.tail=result.then(()=>undefined,()=>undefined);return result;
 }
 html(value,draft=false,request){let editor=false;try{if(request){this.session(request);editor=true;}}catch{}if(draft||editor)value=analytics.strip(value);return new Response(value,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',...(draft?{'X-Robots-Tag':'noindex, nofollow'}:{})}});}
 async handle(request){
  const url=new URL(request.url),route=url.pathname,method=request.method,ip=(request.headers.get('CF-Connecting-IP')||'local').slice(0,100);
  if(!['GET','HEAD','POST','PUT','DELETE'].includes(method))error(405,'不支持此请求方式。');
  if(['POST','PUT','DELETE'].includes(method)&&request.headers.get('origin')!==url.origin)error(403,'请求来源无效。');
  if(this.sweepAt<Date.now()){this.db.prepare('DELETE FROM online_sessions WHERE expires<?').run(Date.now());this.db.prepare('DELETE FROM online_limits WHERE until<?').run(Date.now());this.sweepAt=Date.now()+60000;}
  if(route==='/api/health'&&method==='GET')return json(200,{ok:true,mode:'cloudflare-online'});
  if(route==='/sitemap.xml'&&['GET','HEAD'].includes(method))return new Response(method==='HEAD'?null:seo.sitemap(this.projects.list()),{headers:{'Content-Type':'application/xml; charset=utf-8','Cache-Control':'no-store'}});
  if(route==='/robots.txt'&&['GET','HEAD'].includes(method))return new Response(method==='HEAD'?null:seo.robots(),{headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-cache'}});
  if(route==='/api/login'&&method==='POST'){
   if(this.limited('login:'+ip,12,15*60000))error(429,'登录尝试过多，请稍后再试。');
   const data=await body(request,4096),password=text(data.password,500),username=text(data.username,100);
   let auth=this.getSetting('auth');
   if(!auth){
    let first;
    if(typeof this.env.ADMIN_PASSWORD==='string'&&this.env.ADMIN_PASSWORD.length){
     if(this.env.ADMIN_PASSWORD.length<8)error(503,'Cloudflare 中的 ADMIN_PASSWORD 机密至少需要8个字符。');
     first={username:this.env.ADMIN_USER||'admin',...await hashPassword(this.env.ADMIN_PASSWORD)};
    }else{
     if(bootstrap.algorithm!=='PBKDF2-SHA256'||bootstrap.iterations!==100000||!(/^[a-f0-9]{32}$/.test(bootstrap.salt))||!(/^[a-f0-9]{64}$/.test(bootstrap.hash)))error(503,'首次登录配置无效，请重新上传完整的线上编辑版。');
     first={...bootstrap,username:this.env.ADMIN_USER||bootstrap.username};
    }
    if(username!==first.username||!await verifyPassword(password,first))error(401,'用户名或密码错误。');
    this.putSetting('auth',first);auth=first;
   }else if(username!==auth.username||!await verifyPassword(password,auth))error(401,'用户名或密码错误。');
   const id=randomHex(),csrf=randomHex();this.db.prepare('INSERT INTO online_sessions VALUES(?,?,?,?)').run(id,auth.username,csrf,Date.now()+8*60*60000);
   return json(200,{username:auth.username,csrf},{'Set-Cookie':`bw_session=${id}; Path=/; HttpOnly; SameSite=Strict; Max-Age=28800${url.protocol==='https:'?'; Secure':''}`});
  }
  if(route==='/api/inquiries'&&method==='POST'){
   if(this.limited('inquiry:'+ip,8,10*60000))error(429,'提交过于频繁，请稍后再试。');
   const d=await body(request,16000);if(d.website)return json(201,{ok:true});
   const name=text(d.name,120,true),email=text(d.email,200,true),company=text(d.company,200),country=text(d.country,120,true),requirements=text(d.requirements,5000,true),locale=text(d.locale,10,true);
   if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!LOCALES[locale])error(400,'邮箱或语言无效。');
   const now=new Date().toISOString();this.db.prepare('INSERT INTO inquiries(name,email,company,country,requirements,locale,created,updated) VALUES(?,?,?,?,?,?,?,?)').run(name,email,company,country,requirements,locale,now,now);return json(201,{ok:true});
  }
  if(route.startsWith('/api/admin/')){
   const s=this.session(request,method!=='GET'&&method!=='HEAD');
   if(route==='/api/admin/session'&&method==='GET')return json(200,{username:s.username,csrf:s.csrf});
   if(route==='/api/admin/logout'&&method==='POST'){this.db.prepare('DELETE FROM online_sessions WHERE id=?').run(s.id);return json(200,{ok:true},{'Set-Cookie':'bw_session=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0; Secure'});}
   if(route==='/api/admin/password'&&method==='PUT'){
    const d=await body(request,4096),auth=this.getSetting('auth');if(!await verifyPassword(text(d.current,500,true),auth))error(400,'当前密码不正确。');const next=text(d.next,200,true);if(next.length<8)error(400,'新密码至少8个字符。');this.putSetting('auth',{username:auth.username,...await hashPassword(next)});this.db.exec('DELETE FROM online_sessions');return json(200,{ok:true});
   }
   if(route==='/api/admin/contacts'){
    const current=contactsModule.normalize(this.getSetting('contacts'));
    if(method==='GET')return json(200,current);
    if(method==='PUT'){
     const d=await body(request);if(d.version!==current.version)error(409,'联系方式已更新，请重新加载。');
     const email=text(d.email,2000);if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))error(400,'邮箱格式无效。');
     if(!Array.isArray(d.accounts)||d.accounts.length>100)error(400,'社交账号列表无效。');
     const accounts=d.accounts.map(a=>{if(!a||!['whatsapp','linkedin','facebook','instagram'].includes(a.platform))error(400,'请选择有效的平台。');const platform=a.platform,name=text(a.name,250),value=text(a.value,2000);if(value){if(platform==='whatsapp'&&!/^\+?[\d\s()-]{6,30}$/.test(value))error(400,'WhatsApp 请填写含国家区号的号码。');if(platform!=='whatsapp'){try{const u=new URL(value);if(u.protocol!=='https:'||u.username||u.password)throw Error();}catch{error(400,'社交主页请填写有效的 HTTPS 地址。');}}}return {platform,name,value};});
     const next={version:current.version+1,email,accounts};this.putSetting('contacts',next);return json(200,next);
    }
   }
   if(route.startsWith('/api/admin/projects')){
    // The shared project API consumes the original Fetch request via body().
    const response={};if(await this.projects.api(request,response,route))return response.response;
   }
   if(route==='/api/admin/pages'&&method==='GET')return json(200,Object.keys(LOCALES).map(locale=>({locale,filename:LOCALES[locale],...this.db.prepare('SELECT version,updated FROM pages WHERE locale=?').get(locale)})));
   const page=/^\/api\/admin\/pages\/([a-zA-Z-]+)(?:\/(publish|revert))?$/.exec(route);
   if(page){
    const [,locale,action]=page;if(!LOCALES[locale])error(404,'语言不存在。');const row=this.db.prepare('SELECT * FROM pages WHERE locale=?').get(locale);
    if(method==='GET'&&!action)return json(200,{locale,fields:schemas[locale].fields.filter(f=>!this.projects.legacyIds[locale].has(String(f.id))),values:JSON.parse(row.draft),version:row.version,updated:row.updated,hasUnpublished:row.draft!==row.published});
    if((method==='PUT'&&!action)||(method==='POST'&&action)){
     const d=await body(request,2*1024*1024);if(d.version!==row.version)error(409,'内容已被其他窗口更新，请重新加载后再编辑。');const now=new Date().toISOString();
     if(!action){if(!d.values||typeof d.values!=='object'||Array.isArray(d.values))error(400,'页面内容无效。');const values={};for(const field of schemas[locale].fields){const value=d.values[field.id];if(typeof value!=='string'||value.length>(field.type==='text'?12000:2000))error(400,'页面字段不完整或过长：'+field.label);if(['link','image'].includes(field.type)&&!validUrl(value,field.type==='image'))error(400,'链接无效：'+field.label);values[field.id]=value;}this.db.prepare('UPDATE pages SET draft=?,version=version+1,updated=? WHERE locale=?').run(JSON.stringify(values),now,locale);}
     else if(action==='publish')this.ctx.storage.transactionSync(()=>{this.db.prepare('INSERT INTO revisions(locale,content,created) VALUES(?,?,?)').run(locale,row.published,now);this.db.prepare('UPDATE pages SET published=draft,version=version+1,updated=? WHERE locale=?').run(now,locale);});
     else this.db.prepare('UPDATE pages SET draft=published,version=version+1,updated=? WHERE locale=?').run(now,locale);
     return json(200,{ok:true,version:row.version+1});
    }
   }
   if(route==='/api/admin/homepage-banner'){
    if(method==='GET')return json(200,studio.bannerSettings(this.getSetting('homepageBanner')));
    if(method==='PUT'){const data=await body(request,32000),next=studio.validateBanner(data,studio.bannerSettings(this.getSetting('homepageBanner')),error);this.putSetting('homepageBanner',next);return json(200,next);}
    error(405,'不支持此请求方式。');
   }
   if(route==='/api/admin/appearance'){
    if(method==='GET')return json(200,this.getSetting('appearance'));
    if(method==='PUT'){const d=await body(request,8000);for(const k of ['primary','background','accent'])if(!/^#[a-f0-9]{6}$/i.test(d[k]))error(400,'颜色格式无效。');if(typeof d.fontScale!=='number'||d.fontScale<0.85||d.fontScale>1.25)error(400,'字号比例需在0.85至1.25之间。');for(const k of ['logo','heroImage'])if(typeof d[k]!=='string'||!validUrl(d[k],true))error(400,'图片地址无效。');this.putSetting('appearance',{primary:d.primary,background:d.background,accent:d.accent,fontScale:d.fontScale,logo:d.logo,heroImage:d.heroImage});return json(200,{ok:true});}
   }
   if(route==='/api/admin/media'&&method==='POST')return this.upload(request);
   if(route==='/api/admin/backup'&&method==='GET')return json(200,{created:new Date().toISOString(),runtime:'cloudflare-online',pages:this.db.prepare('SELECT * FROM pages').all(),projects:this.projects.list(),inquiries:this.db.prepare('SELECT * FROM inquiries').all(),contacts:this.getSetting('contacts'),appearance:this.getSetting('appearance'),homepageBanner:studio.bannerSettings(this.getSetting('homepageBanner')),revisions:this.db.prepare('SELECT * FROM revisions').all()},{'Content-Disposition':'attachment; filename="buildwise-backup.json"'});
   const filter=()=>{
    const query=(url.searchParams.get('q')||'').slice(0,200),status=url.searchParams.get('status')||'',clauses=[],args=[];
    if(query){clauses.push("(name LIKE ? ESCAPE '\\' OR email LIKE ? ESCAPE '\\' OR company LIKE ? ESCAPE '\\' OR country LIKE ? ESCAPE '\\' OR requirements LIKE ? ESCAPE '\\')");const pattern='%'+query.replace(/[\\%_]/g,'\\$&')+'%';args.push(...Array(5).fill(pattern));}
    if(status){if(!['new','contacted','qualified','closed','spam'].includes(status))error(400,'状态无效。');clauses.push('status=?');args.push(status);}return {where:clauses.length?' WHERE '+clauses.join(' AND '):'',args};
   };
   if(route==='/api/admin/inquiries'&&method==='GET'){const {where,args}=filter(),page=Math.max(1,Math.min(100000,Number(url.searchParams.get('page'))||1));return json(200,{total:this.db.prepare('SELECT count(*) AS n FROM inquiries'+where).get(...args).n,page,items:this.db.prepare('SELECT * FROM inquiries'+where+' ORDER BY id DESC LIMIT 25 OFFSET ?').all(...args,(page-1)*25),counts:this.db.prepare('SELECT status,count(*) AS n FROM inquiries GROUP BY status').all()});}
   if(route==='/api/admin/inquiries.csv'&&method==='GET'){const {where,args}=filter(),rows=this.db.prepare('SELECT * FROM inquiries'+where+' ORDER BY id DESC').all(...args),keys=['id','name','email','company','country','requirements','locale','status','notes','created','updated'];return new Response('\ufeff'+[keys.map(csvCell).join(','),...rows.map(r=>keys.map(k=>csvCell(r[k])).join(','))].join('\r\n'),{headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="buildwise-inquiries.csv"','Cache-Control':'no-store'}});}
   const lead=/^\/api\/admin\/inquiries\/(\d+)$/.exec(route);
   if(lead){const id=Number(lead[1]),row=this.db.prepare('SELECT * FROM inquiries WHERE id=?').get(id);if(!row)error(404,'记录不存在。');if(method==='DELETE'){this.db.prepare('DELETE FROM inquiries WHERE id=?').run(id);return json(200,{ok:true});}if(method==='PUT'){const d=await body(request,24000);if(d.version!==row.version)error(409,'记录已更新，请重新加载。');if(!['new','contacted','qualified','closed','spam'].includes(d.status))error(400,'状态无效。');this.db.prepare('UPDATE inquiries SET status=?,notes=?,updated=?,version=version+1 WHERE id=?').run(d.status,text(d.notes,10000),new Date().toISOString(),id);return json(200,{ok:true});}}
   error(404,'接口不存在。');
  }
  if(method!=='GET'&&method!=='HEAD')error(405,'不支持此请求方式。');
  if(/^\/media\/[a-f0-9]+\.(png|jpg|webp)$/.test(route))return this.image(route.slice('/media/'.length),method);
  if(route==='/preview'){this.session(request);const locale=url.searchParams.get('lang')||'en';if(!LOCALES[locale])error(404,'语言不存在。');return this.html(this.render(locale,true),true);}
  if(['/privacy','/service-terms'].includes(route)){const locale=url.searchParams.get('lang')||'en';if(!LOCALES[locale])error(404,'语言不存在。');return this.html(studio.page(route,locale,this.getSetting('contacts')),false,request);}
  const project=this.projects.publicPage(url);if(project!==null)return this.html(studio.decorate(project,url.searchParams.get('lang')||'en',route),false,request);
  const locale=Object.keys(LOCALES).find(k=>route==='/'+LOCALES[k]||(route==='/'&&k==='en'));if(locale)return this.html(this.render(locale),false,request);
  error(404,'页面不存在。');
 }
 async upload(request){
  const d=await body(request,7*1024*1024),encoded=text(d.data,7*1024*1024,true);if(encoded.length%4!==0||!/^[A-Za-z0-9+/]*={0,2}$/.test(encoded))error(400,'图片编码无效。');
  const buffer=Buffer.from(encoded,'base64');if(buffer.length>5*1024*1024)error(413,'图片不可超过5MB。');
  let ext;if(buffer.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))ext='png';else if(buffer[0]===255&&buffer[1]===216&&buffer[2]===255)ext='jpg';else if(buffer.toString('ascii',0,4)==='RIFF'&&buffer.toString('ascii',8,12)==='WEBP')ext='webp';else error(400,'只支持PNG、JPEG或WebP图片。');
  const id=randomHex().slice(0,32)+'.'+ext,mime={png:'image/png',jpg:'image/jpeg',webp:'image/webp'}[ext];
  this.ctx.storage.transactionSync(()=>{this.db.prepare('INSERT INTO online_media VALUES(?,?,?,?)').run(id,mime,buffer.length,new Date().toISOString());for(let offset=0,n=0;offset<buffer.length;offset+=256*1024,n++)this.db.prepare('INSERT INTO online_media_chunks VALUES(?,?,?)').run(id,n,new Uint8Array(buffer.subarray(offset,offset+256*1024)).buffer);});
  return json(201,{url:'/media/'+id});
 }
 image(id,method){const meta=this.db.prepare('SELECT * FROM online_media WHERE id=?').get(id);if(!meta)return new Response('Image not found',{status:404});let value=null;if(method!=='HEAD'){value=new Uint8Array(meta.size);let offset=0;for(const part of this.db.prepare('SELECT bytes FROM online_media_chunks WHERE id=? ORDER BY n').all(id)){const data=new Uint8Array(part.bytes);value.set(data,offset);offset+=data.length;}}return new Response(value,{headers:{'Content-Type':meta.mime,'Cache-Control':'public, max-age=31536000, immutable','Content-Length':String(meta.size)}});}
}
