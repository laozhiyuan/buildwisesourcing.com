'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const ROOT = __dirname;
const DATA = path.resolve(process.env.DATA_DIR || path.join(ROOT, 'data'));
const UPLOADS = path.join(DATA, 'uploads');
fs.mkdirSync(UPLOADS, { recursive: true });
const db = new DatabaseSync(path.join(DATA, 'buildwise.sqlite'));
db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
 CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS pages (locale TEXT PRIMARY KEY, draft TEXT NOT NULL, published TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1, updated TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS revisions (id INTEGER PRIMARY KEY, locale TEXT NOT NULL, content TEXT NOT NULL, created TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS inquiries (id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL, company TEXT NOT NULL, country TEXT NOT NULL, requirements TEXT NOT NULL, locale TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'new', notes TEXT NOT NULL DEFAULT '', created TEXT NOT NULL, updated TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1);`);
const getSetting = key => { const r = db.prepare('SELECT value FROM settings WHERE key=?').get(key); return r ? JSON.parse(r.value) : null; };
const putSetting = (key, value) => db.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key, JSON.stringify(value));
function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
 return { salt, hash: crypto.scryptSync(password, salt, 64).toString('hex') };
}
function verifyPassword(password, saved) {
 const test = hashPassword(password, saved.salt).hash;
 return crypto.timingSafeEqual(Buffer.from(test, 'hex'), Buffer.from(saved.hash, 'hex'));
}
if (!getSetting('auth')) {
 const password = process.env.ADMIN_PASSWORD || crypto.randomBytes(18).toString('base64url');
 if (password.length < 8) throw new Error('ADMIN_PASSWORD must contain at least 8 characters.');
 putSetting('auth', { username: process.env.ADMIN_USER || 'admin', ...hashPassword(password) });
 if (!process.env.ADMIN_PASSWORD) {
  fs.writeFileSync(path.join(DATA, '首次登录信息.txt'), `BuildWise 后台首次登录\n用户名：${process.env.ADMIN_USER || 'admin'}\n密码：${password}\n\n登录后请修改密码。此文件及整个 data 文件夹不可公开上传。\n`, { mode: 0o600 });
  console.log('首次登录信息已保存至：' + path.join(DATA, '首次登录信息.txt'));
 }
}
const LOCALES = { en: 'index.html', 'zh-CN': 'index-zh.html', ar: 'index-ar.html', fr: 'index-fr.html', es: 'index-es.html' };
const schemas = {};
for (const [locale, filename] of Object.entries(LOCALES)) {
 const seed = JSON.parse(fs.readFileSync(path.join(ROOT, 'cms', locale + '.json'), 'utf8'));
 schemas[locale] = seed;
 db.prepare('INSERT OR IGNORE INTO pages(locale,draft,published,updated) VALUES(?,?,?,?)').run(locale, JSON.stringify(seed.values), JSON.stringify(seed.values), new Date().toISOString());
}
if (!getSetting('appearance')) putSetting('appearance', { primary: '#173831', background: '#f5f3ec', accent: '#d9ed92', fontScale: 1, logo: '', heroImage: '' });
const projects = require('./projects.cjs')({db,schemas,LOCALES,esc:value=>esc(value),text,error,validUrl,body,json:(...args)=>json(...args),getSetting});
const sessions = new Map(), limits = new Map();
function limited(key, max, interval) {
 const now = Date.now(); let state = limits.get(key);
 if (!state || now > state.until) { state = { count: 0, until: now + interval }; limits.set(key, state); }
 state.count++; return state.count > max;
}
setInterval(() => { const now = Date.now(); for (const [k,v] of sessions) if(v.expires < now) sessions.delete(k); for (const[k,v]of limits) if(v.until<now)limits.delete(k); }, 60000).unref();
const esc = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const json = (res, status, value) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(value)); };
function error(status, message) { const e = new Error(message); e.status = status; throw e; }
async function body(req, max = 1024 * 1024) {
 if (!(req.headers['content-type'] || '').startsWith('application/json')) error(415, '请使用 JSON 请求。');
 let size = 0; const chunks = [];
 for await (const chunk of req) { size += chunk.length; if (size > max) error(413, '提交内容过大。'); chunks.push(chunk); }
 try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { error(400, '无效的 JSON。'); }
}
function text(value, max, required = false) {
 if (typeof value !== 'string') { if(required)error(400,'缺少必要信息。'); return ''; }
 const s = value.trim(); if(s.length>max || (required&&!s)) error(400, '字段为空或超出长度限制。'); return s;
}
function session(req) {
 const id = /(?:^|;\s*)bw_session=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie || '')?.[1];
 const s = id && sessions.get(id);
 if (!s || s.expires < Date.now()) error(401, '请先登录后台。');
 return { ...s, id };
}
function checkOrigin(req) {
 const origin = req.headers.origin;
 const expected = process.env.PUBLIC_URL ? new URL(process.env.PUBLIC_URL).origin : `http://${req.headers.host}`;
 if (origin !== expected) error(403, '请求来源无效。');
}
function admin(req, mutation = false) {
 const s = session(req);
 if (mutation && req.headers['x-csrf-token'] !== s.csrf) error(403, '安全校验失败，请重新登录。');
 return s;
}
function validUrl(value, image = false) {
 if (!value) return true;
 if (/^\/media\/[a-f0-9]+\.(png|jpg|webp)$/.test(value)) return true;
 if (!image && /^\/projects(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)?(?:\?lang=(?:en|zh-CN|ar|fr|es))?$/.test(value)) return true;
 if (!image && (/^#[a-z0-9_-]*$/i.test(value) || Object.values(LOCALES).some(f => value === f || value.startsWith(f + '#')))) return true;
 try { const u = new URL(value); return image ? u.protocol === 'https:' : ['https:','http:','mailto:','tel:'].includes(u.protocol); } catch { return false; }
}
function validatePage(locale, values) {
 if (!values || typeof values !== 'object' || Array.isArray(values)) error(400,'页面内容无效。');
 const schema = schemas[locale]; const out = {};
 for (const field of schema.fields) {
  if (typeof values[field.id] !== 'string') error(400,'页面字段不完整：'+field.label);
  const value = values[field.id]; if (value.length > (field.type==='text'?12000:2000)) error(400,'字段内容过长。');
  if (['link','image'].includes(field.type) && !validUrl(value,field.type==='image')) error(400,'链接无效：'+field.label);
  out[field.id] = value;
 }
 return out;
}
function render(locale, draft = false) {
 const row = db.prepare('SELECT draft,published FROM pages WHERE locale=?').get(locale);
 const values = JSON.parse(row[draft?'draft':'published']);
 let html = fs.readFileSync(path.join(ROOT,'cms',locale+'.html'),'utf8').replace(/__BW_FIELD_(\d+)__/g, (_, id) => esc(values[id] ?? ''));
 const settings = getSetting('appearance');
 const appearance = `<style>:root{--ink:${settings.primary};--paper:${settings.background};--lime:${settings.accent}}body{zoom:${settings.fontScale}}.dark,.button,.compare thead,.example-badge,.reason-card.design-reason{background:${settings.primary}}body,header{background:${settings.background}}.saving{background:${settings.accent}}</style>`;
 html = html.replace('</head>',appearance+'<script src="/language.js"></script></head>');
 if (settings.logo) html = html.replace(/<span class="mark"[^>]*>[\s\S]*?<\/span>/,`<img class="custom-logo" src="${esc(settings.logo)}" alt="BuildWise" style="width:44px;height:44px;object-fit:contain">`);
 if (settings.heroImage) html = html.replace('class="drawing"','class="drawing custom-hero"').replace(/<svg viewBox="0 0 500 400"[\s\S]*?<\/svg>/,`<img src="${esc(settings.heroImage)}" alt="" style="width:100%;height:400px;object-fit:cover;display:block;margin-top:30px">`);
 return require('./studio-pages.cjs').decorate(require('./contacts.cjs')(projects.home(html,locale),locale,getSetting('contacts')),locale);
}
function inquiryFilter(url) {
 const q = (url.searchParams.get('q') || '').slice(0,200), status = url.searchParams.get('status') || '';
 const clauses = [], args=[];
 if(q){clauses.push("(name LIKE ? ESCAPE '\\' OR email LIKE ? ESCAPE '\\' OR company LIKE ? ESCAPE '\\' OR country LIKE ? ESCAPE '\\' OR requirements LIKE ? ESCAPE '\\')");const pattern='%'+q.replace(/[\\%_]/g,'\\$&')+'%';args.push(...Array(5).fill(pattern));}
 if(status){if(!['new','contacted','qualified','closed','spam'].includes(status))error(400,'状态无效。');clauses.push('status=?');args.push(status);}
 return { where: clauses.length?' WHERE '+clauses.join(' AND '):'', args };
}
function csvCell(value) { let s=String(value ?? '');if(/^[\s]*[=+@-]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'; }
async function handle(req,res) {
 res.setHeader('X-Content-Type-Options','nosniff');
 res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
 res.setHeader('X-Frame-Options','SAMEORIGIN');
 res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');
 const url = new URL(req.url, `http://${req.headers.host}`), route=url.pathname;
 const ip=req.socket.remoteAddress;
 if(!['GET','POST','PUT','DELETE','HEAD'].includes(req.method))error(405,'不支持此请求方式。');
 if(['POST','PUT','DELETE'].includes(req.method)) checkOrigin(req);
 if(route==='/api/health'&&req.method==='GET') return json(res,200,{ok:true});
 if(route==='/api/login'&&req.method==='POST') {
  if(limited('login:'+ip,12,15*60000))error(429,'登录尝试过多，请稍后再试。');
  const data=await body(req,4096), auth=getSetting('auth');
  if(text(data.username,100)!==auth.username || !verifyPassword(text(data.password,500),auth))error(401,'用户名或密码错误。');
  const id=crypto.randomBytes(32).toString('hex'), csrf=crypto.randomBytes(24).toString('hex');
  sessions.set(id,{username:auth.username,csrf,expires:Date.now()+8*60*60000});
  const secure=process.env.COOKIE_SECURE==='true'||process.env.PUBLIC_URL?.startsWith('https:');
  res.setHeader('Set-Cookie',`bw_session=${id}; Path=/; HttpOnly; SameSite=Strict; Max-Age=28800${secure?'; Secure':''}`);
  return json(res,200,{username:auth.username,csrf});
 }
 if(route==='/api/inquiries'&&req.method==='POST') {
  if(limited('inquiry:'+ip,8,10*60000))error(429,'提交过于频繁，请稍后再试。');
  const data=await body(req,16000); if(data.website) return json(res,201,{ok:true});
  const name=text(data.name,120,true),email=text(data.email,200,true),company=text(data.company,200),country=text(data.country,120,true),requirements=text(data.requirements,5000,true),locale=text(data.locale,10,true);
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!LOCALES[locale])error(400,'邮箱或语言无效。');
  const now=new Date().toISOString();db.prepare('INSERT INTO inquiries(name,email,company,country,requirements,locale,created,updated) VALUES(?,?,?,?,?,?,?,?)').run(name,email,company,country,requirements,locale,now,now);
  return json(res,201,{ok:true});
 }
 if(route.startsWith('/api/admin/')) {
  const s=admin(req,req.method!=='GET');
  if(route==='/api/admin/contacts'){
   const current=require('./contacts.cjs').normalize(getSetting('contacts')||JSON.parse(fs.readFileSync(path.join(ROOT,'contacts.json'),'utf8')));
   if(req.method==='GET')return json(res,200,current);
   if(req.method==='PUT'){
    const d=await body(req,1048576);if(d.version!==current.version)error(409,'联系方式已更新，请重新加载。');
    const next={version:current.version+1,email:text(d.email,2000),accounts:[]};
    if(next.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(next.email))error(400,'邮箱格式无效。');
    if(!Array.isArray(d.accounts))error(400,'社交账号列表无效。');
    next.accounts=d.accounts.map(account=>{
     if(!account||!['whatsapp','linkedin','facebook','instagram'].includes(account.platform))error(400,'请选择有效的平台。');
     const platform=account.platform,name=text(account.name,250),value=text(account.value,2000);
     if(value){
      if(platform==='whatsapp'&&!/^\+?[\d\s()-]{6,30}$/.test(value))error(400,'WhatsApp 请填写含国家区号的号码。');
      if(platform!=='whatsapp'){try{const u=new URL(value);if(u.protocol!=='https:'||u.username||u.password)throw Error();}catch{error(400,'社交主页请填写有效的 HTTPS 地址。');}}
     }
     return {platform,name,value};
    });
    putSetting('contacts',next);return json(res,200,next);
   }
   error(405,'不支持此请求方式。');
  }
  if(await projects.api(req,res,route))return;
  if(route==='/api/admin/session'&&req.method==='GET') return json(res,200,{username:s.username,csrf:s.csrf});
  if(route==='/api/admin/logout'&&req.method==='POST'){sessions.delete(s.id);res.setHeader('Set-Cookie','bw_session=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0');return json(res,200,{ok:true});}
  if(route==='/api/admin/password'&&req.method==='PUT'){
   const data=await body(req,4096),auth=getSetting('auth');
   if(!verifyPassword(text(data.current,500,true),auth))error(400,'当前密码不正确。');
   const next=text(data.next,200,true);if(next.length<8)error(400,'新密码至少8个字符。');
   putSetting('auth',{username:auth.username,...hashPassword(next)});sessions.clear();return json(res,200,{ok:true});
  }
  if(route==='/api/admin/pages'&&req.method==='GET')return json(res,200,Object.keys(LOCALES).map(locale=>({locale,filename:LOCALES[locale],...db.prepare('SELECT version,updated FROM pages WHERE locale=?').get(locale)})));
  const pageMatch=/^\/api\/admin\/pages\/([a-zA-Z-]+)(?:\/(publish|revert))?$/.exec(route);
  if(pageMatch){
   const [,locale,action]=pageMatch;if(!LOCALES[locale])error(404,'语言不存在。');
   const row=db.prepare('SELECT * FROM pages WHERE locale=?').get(locale);
   if(req.method==='GET'&&!action)return json(res,200,{locale,fields:schemas[locale].fields.filter(f=>!projects.legacyIds[locale].has(String(f.id))),values:JSON.parse(row.draft),version:row.version,updated:row.updated,hasUnpublished:row.draft!==row.published});
   if((req.method==='PUT'&&!action)||(req.method==='POST'&&action)){
    const data=await body(req,2*1024*1024);if(data.version!==row.version)error(409,'内容已被其他窗口更新，请重新加载后再编辑。');
    if(!action){const values=validatePage(locale,data.values);db.prepare('UPDATE pages SET draft=?,version=version+1,updated=? WHERE locale=?').run(JSON.stringify(values),new Date().toISOString(),locale);}
    else if(action==='publish'){db.exec('BEGIN');try{db.prepare('INSERT INTO revisions(locale,content,created) VALUES(?,?,?)').run(locale,row.published,new Date().toISOString());db.prepare('UPDATE pages SET published=draft,version=version+1,updated=? WHERE locale=?').run(new Date().toISOString(),locale);db.exec('COMMIT');}catch(e){db.exec('ROLLBACK');throw e;}}
    else if(action==='revert')db.prepare('UPDATE pages SET draft=published,version=version+1,updated=? WHERE locale=?').run(new Date().toISOString(),locale);
    return json(res,200,{ok:true,version:row.version+1});
   }
  }
  if(route==='/api/admin/appearance'){
   if(req.method==='GET')return json(res,200,getSetting('appearance'));
   if(req.method==='PUT'){const d=await body(req,8000);for(const k of ['primary','background','accent'])if(!/^#[a-f0-9]{6}$/i.test(d[k]))error(400,'颜色格式无效。');if(typeof d.fontScale!=='number'||d.fontScale<0.85||d.fontScale>1.25)error(400,'字号比例需在0.85至1.25之间。');for(const k of ['logo','heroImage'])if(typeof d[k]!=='string'||!validUrl(d[k],true))error(400,'图片地址无效。');putSetting('appearance',{primary:d.primary,background:d.background,accent:d.accent,fontScale:d.fontScale,logo:d.logo,heroImage:d.heroImage});return json(res,200,{ok:true});}
  }
  if(route==='/api/admin/media'&&req.method==='POST'){
   const d=await body(req,7*1024*1024),encoded=text(d.data,7*1024*1024,true),buffer=Buffer.from(encoded,'base64');if(buffer.length>5*1024*1024)error(413,'图片不可超过5MB。');
   let ext;if(buffer.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))ext='png';else if(buffer[0]===255&&buffer[1]===216&&buffer[2]===255)ext='jpg';else if(buffer.toString('ascii',0,4)==='RIFF'&&buffer.toString('ascii',8,12)==='WEBP')ext='webp';else error(400,'只支持PNG、JPEG或WebP图片。');
   const name=crypto.randomBytes(16).toString('hex')+'.'+ext;fs.writeFileSync(path.join(UPLOADS,name),buffer);return json(res,201,{url:'/media/'+name});
  }
  if(route==='/api/admin/inquiries'&&req.method==='GET'){
   const {where,args}=inquiryFilter(url);const page=Math.max(1,Math.min(100000,Number(url.searchParams.get('page'))||1));
   const total=db.prepare('SELECT count(*) AS n FROM inquiries'+where).get(...args).n;
   const items=db.prepare('SELECT * FROM inquiries'+where+' ORDER BY id DESC LIMIT 25 OFFSET ?').all(...args,(page-1)*25);
   return json(res,200,{total,page,items,counts:db.prepare('SELECT status,count(*) AS n FROM inquiries GROUP BY status').all()});
  }
  if(route==='/api/admin/inquiries.csv'&&req.method==='GET'){
   const {where,args}=inquiryFilter(url),rows=db.prepare('SELECT * FROM inquiries'+where+' ORDER BY id DESC').all(...args),keys=['id','name','email','company','country','requirements','locale','status','notes','created','updated'];
   res.writeHead(200,{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="buildwise-inquiries.csv"','Cache-Control':'no-store'});return res.end('\ufeff'+[keys.map(csvCell).join(','),...rows.map(row=>keys.map(k=>csvCell(row[k])).join(','))].join('\r\n'));
  }
  const lead=/^\/api\/admin\/inquiries\/(\d+)$/.exec(route);
  if(lead){const row=db.prepare('SELECT * FROM inquiries WHERE id=?').get(Number(lead[1]));if(!row)error(404,'记录不存在。');
   if(req.method==='PUT'){const d=await body(req,24000);if(d.version!==row.version)error(409,'记录已更新，请重新加载。');if(!['new','contacted','qualified','closed','spam'].includes(d.status))error(400,'状态无效。');const notes=text(d.notes,10000);db.prepare('UPDATE inquiries SET status=?,notes=?,updated=?,version=version+1 WHERE id=?').run(d.status,notes,new Date().toISOString(),row.id);return json(res,200,{ok:true});}
   if(req.method==='DELETE'){db.prepare('DELETE FROM inquiries WHERE id=?').run(row.id);return json(res,200,{ok:true});}
  }
  if(route==='/api/admin/backup'&&req.method==='GET'){
   res.writeHead(200,{'Content-Type':'application/json; charset=utf-8','Content-Disposition':'attachment; filename="buildwise-backup.json"','Cache-Control':'no-store'});return res.end(JSON.stringify({created:new Date().toISOString(),pages:db.prepare('SELECT * FROM pages').all(),projects:projects.list(),inquiries:db.prepare('SELECT * FROM inquiries').all(),contacts:getSetting('contacts'),appearance:getSetting('appearance'),revisions:db.prepare('SELECT * FROM revisions').all()},null,2));
  }
  error(404,'接口不存在。');
 }
 if(req.method!=='GET'&&req.method!=='HEAD')error(405,'不支持此请求方式。');
 if(['/privacy','/service-terms'].includes(route)){
  const locale=url.searchParams.get('lang')||'en';if(!LOCALES[locale])error(404,'语言不存在。');
  const html=require('./studio-pages.cjs').page(route,locale,getSetting('contacts')||JSON.parse(fs.readFileSync(path.join(ROOT,'contacts.json'),'utf8')));
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache'});return res.end(req.method==='HEAD'?'':html);
 }
 const projectHTML=projects.publicPage(url);
 if(projectHTML!==null){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache'});return res.end(req.method==='HEAD'?'':require('./studio-pages.cjs').decorate(projectHTML,url.searchParams.get('lang')||'en').replace('</head>','<script src="/language.js"></script></head>'));}
 if(route==='/preview'){
  session(req);const locale=url.searchParams.get('lang')||'en';if(!LOCALES[locale])error(404,'语言不存在。');res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow'});return res.end(render(locale,true));
 }
 const locale=Object.keys(LOCALES).find(k=>route==='/'+LOCALES[k]||(route==='/'&&k==='en'));
 if(locale){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache'});return res.end(req.method==='HEAD'?'':render(locale));}
 let file;
 if(route==='/admin'||route==='/admin/'){file=path.join(ROOT,'admin','index.html');res.setHeader('X-Robots-Tag','noindex, nofollow');res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: https:; frame-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'");}
 else if(/^\/admin\/(admin\.js|admin\.css)$/.test(route))file=path.join(ROOT,route.slice(1));
 else if(['/visual-refinement.css','/site-enhancements.js','/site-client.js','/language.js','/favicon.svg','/projects.css'].includes(route))file=path.join(ROOT,route.slice(1));
 else if(/^\/media\/[a-f0-9]+\.(png|jpg|webp)$/.test(route))file=path.join(UPLOADS,path.basename(route));
 if(!file||!fs.existsSync(file))error(404,'页面不存在。');
 const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp'};
 res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':route.startsWith('/admin')?'no-store':'no-cache'});res.end(req.method==='HEAD'?'':fs.readFileSync(file));
}
const server=http.createServer((req,res)=>handle(req,res).catch(e=>{if(!e.status)console.error(e);if(!res.headersSent)json(res,e.status||500,{error:e.status?e.message:'服务器暂时无法处理请求，请稍后再试。'});else res.end();}));
server.requestTimeout=30000;server.headersTimeout=15000;
server.listen(Number(process.env.PORT)||3000,process.env.HOST||'127.0.0.1',()=>console.log(`BuildWise 网站：http://${process.env.HOST||'127.0.0.1'}:${server.address().port} | 后台：/admin`));
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>{server.close(()=>{db.close();process.exit(0);});});
