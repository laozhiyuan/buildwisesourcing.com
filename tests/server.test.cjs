const { test, before, after }=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const{spawn}=require('node:child_process');
let child,temp,origin,cookie='',csrf='';
const password='Test-only-password-8247';
async function request(route,method='GET',data,auth=true,headers={}){
 const r=await fetch(origin+route,{method,headers:{...(method!=='GET'?{'Content-Type':'application/json',Origin:origin}:{}),...(auth?{Cookie:cookie,'X-CSRF-Token':csrf}:{}),...headers},...(data===undefined?{}:{body:JSON.stringify(data)})});
 const type=r.headers.get('content-type')||'';return {status:r.status,body:type.includes('application/json')?await r.json():await r.text(),headers:r.headers};
}
before(async()=>{
 temp=fs.mkdtempSync(path.join(os.tmpdir(),'buildwise-test-'));const port=43000+Math.floor(Math.random()*10000);origin='http://127.0.0.1:'+port;
 child=spawn(process.execPath,['server.cjs'],{cwd:path.resolve(__dirname,'..'),env:{...process.env,PORT:String(port),HOST:'127.0.0.1',DATA_DIR:temp,ADMIN_PASSWORD:password},stdio:['ignore','pipe','pipe']});
 let ready=false;for(let i=0;i<80;i++){try{const r=await fetch(origin+'/api/health');if(r.ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,75));}assert.ok(ready,'test server started');
});
after(async()=>{if(child){await new Promise(resolve=>{child.once('exit',resolve);child.kill();});}fs.rmSync(temp,{recursive:true,force:true});});
test('website, authenticated CMS and inquiry lifecycle',async t=>{
 await t.test('serves all five pages without leaking internal files',async()=>{
  for(const f of ['index.html','index-zh.html','index-ar.html','index-fr.html','index-es.html']){const r=await request('/'+f);assert.equal(r.status,200);assert.ok(!r.body.includes('__BW_FIELD_'));assert.match(r.body,/site-client\.js/);}
  for(const f of ['/data/buildwise.sqlite','/backups/','/server.cjs','/cms/en.json','/build-languages.cjs'])assert.equal((await request(f)).status,404);
  assert.equal((await request('/api/admin/inquiries')).status,401);
  assert.equal((await request('/api/admin/backup')).status,401);
 });
 await t.test('integrates editable consulting services and localized policy pages',async()=>{
  const pages={en:'index.html','zh-CN':'index-zh.html',fr:'index-fr.html',es:'index-es.html',ar:'index-ar.html'};
  for(const [locale,file] of Object.entries(pages)){
   const home=(await request('/'+file)).body;
   assert.equal((home.match(/<article class="service">/g)||[]).length,6);
   assert.equal((home.match(/<details class="faq-item">/g)||[]).length,8);
   assert.match(home,new RegExp('/privacy\\?lang='+locale));
   assert.ok(!home.includes('class="design-capabilities"'),'repeated capability panel removed');
   for(const route of ['/privacy','/service-terms']){
    const policy=await request(route+'?lang='+locale);
    assert.equal(policy.status,200);assert.match(policy.body,new RegExp('<html lang="'+locale+'"'));
    assert.match(policy.body,/mailto:laozhiyuan0309@gmail\.com/);
    assert.equal((policy.body.match(/class="policy-clause"/g)||[]).length,6);
    assert.ok(!policy.body.includes('__BW_FIELD_'));
   }
  }
  assert.equal((await request('/privacy?lang=unknown')).status,404);
 });
 await t.test('requires correct credentials and a same-origin login',async()=>{
  assert.equal((await request('/api/login','POST',{username:'admin',password:'wrong'},false)).status,401);
  assert.equal((await request('/api/login','POST',{username:'admin',password},false,{Origin:'https://evil.example'})).status,403);
  const r=await request('/api/login','POST',{username:'admin',password},false);assert.equal(r.status,200);cookie=r.headers.get('set-cookie').split(';')[0];csrf=r.body.csrf;assert.match(r.headers.get('set-cookie'),/HttpOnly/);
 });
 await t.test('draft preview differs from public page until publish; stale writes rejected',async()=>{
  const p=await request('/api/admin/pages/en');assert.equal(p.status,200);const field=p.body.fields.find(f=>p.body.values[f.id].includes('Design insight.'));assert.ok(field);const original=p.body.values[field.id];
  const values={...p.body.values,[field.id]:'CMS <script>alert(1)</script> & review'};
  assert.equal((await request('/api/admin/pages/en','PUT',{version:p.body.version,values},true,{'X-CSRF-Token':'wrong'})).status,403);
  let saved=await request('/api/admin/pages/en','PUT',{version:p.body.version,values});assert.equal(saved.status,200);
  assert.equal((await request('/api/admin/pages/en','PUT',{version:p.body.version,values})).status,409);
  assert.ok(!(await request('/')).body.includes('CMS &lt;script&gt;'));
  assert.ok((await request('/preview?lang=en')).body.includes('CMS &lt;script&gt;'));
  assert.equal((await request('/preview?lang=en','GET',undefined,false)).status,401);
  assert.equal((await request('/api/admin/pages/en/publish','POST',{version:saved.body.version})).status,200);
  assert.ok((await request('/')).body.includes('CMS &lt;script&gt;'));
  let fresh=(await request('/api/admin/pages/en')).body;fresh.values[field.id]=original;saved=await request('/api/admin/pages/en','PUT',{version:fresh.version,values:fresh.values});await request('/api/admin/pages/en/publish','POST',{version:saved.body.version});
 });
 await t.test('rejects executable links and validates appearance and uploads',async()=>{
  const p=(await request('/api/admin/pages/en')).body;const link=p.fields.find(f=>f.type==='link');p.values[link.id]='javascript:alert(1)';assert.equal((await request('/api/admin/pages/en','PUT',{version:p.version,values:p.values})).status,400);
  const appearance=(await request('/api/admin/appearance')).body;assert.equal((await request('/api/admin/appearance','PUT',{...appearance,primary:'red;display:none'})).status,400);
  assert.equal((await request('/api/admin/media','POST',{data:Buffer.from('<svg onload=alert(1)>').toString('base64')})).status,400);
  const r=await request('/api/admin/media','POST',{data:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aS6kAAAAASUVORK5CYII='});assert.equal(r.status,201);assert.equal((await fetch(origin+r.body.url)).status,200);
 });
 let leadId;
 await t.test('validates public inquiries, stores and searches real submissions',async()=>{
  assert.equal((await request('/api/inquiries','POST',{name:'a'},false)).status,400);
  const data={name:'=Test buyer',email:'buyer@example.com',company:'QA & Partners',country:'Test market',requirements:'Steel structure procurement',locale:'en',website:''};
  assert.equal((await request('/api/inquiries','POST',data,false,{Origin:'https://evil.example'})).status,403);
  assert.equal((await request('/api/inquiries','POST',{...data,website:'spam'},false)).status,201);
  assert.equal((await request('/api/inquiries','POST',data,false)).status,201);
  const list=(await request('/api/admin/inquiries?q=QA%20%26%20Partners')).body;assert.equal(list.total,1);assert.equal(list.items[0].requirements,data.requirements);leadId=list.items[0].id;
 });
 await t.test('persists follow-up, safely exports, backs up and deletes inquiry',async()=>{
  const row=(await request('/api/admin/inquiries')).body.items[0];assert.equal((await request('/api/admin/inquiries/'+leadId,'PUT',{version:row.version,status:'contacted',notes:'Request drawings'})).status,200);
  assert.equal((await request('/api/admin/inquiries/'+leadId,'PUT',{version:row.version,status:'closed',notes:''})).status,409);
  assert.equal((await request('/api/admin/inquiries?status=contacted')).body.total,1);
  const csv=await request('/api/admin/inquiries.csv');assert.equal(csv.status,200);assert.ok(csv.body.includes("'=Test buyer"));assert.ok(csv.body.includes('Request drawings'));
  const backup=(await request('/api/admin/backup')).body;assert.equal(backup.inquiries.length,1);assert.ok(backup.pages.length===5);assert.ok(!JSON.stringify(backup).includes(password));
  assert.equal((await request('/api/admin/inquiries/'+leadId,'DELETE')).status,200);assert.equal((await request('/api/admin/inquiries')).body.total,0);
 });
 await t.test('project publishing, localization, images, conflict checks and removal',async()=>{
  assert.equal((await request('/api/admin/projects','GET',undefined,false)).status,401);
  const items=(await request('/api/admin/projects')).body;assert.equal(items.length,4);assert.equal(items[0].content.en.title,'Guangzhou Baiyun International Airport');
  assert.match((await request('/')).body,/href="\/projects\?lang=en"/);
  const data={slug:'test-project',position:9,published:false,cover:'',gallery:[],content:{en:{title:'Project <script>',category:'Transport',summary:'Test summary',body:'First paragraph\n\nSecond paragraph',sections:[{text:'Section <one>',image:'https://example.com/section.jpg',caption:'Photo <caption>'},{text:'Section two',image:'',caption:''}]},'zh-CN':{title:'测试工程',body:'工程介绍'}}};
  let response=await request('/api/admin/projects','POST',data);assert.equal(response.status,201);const id=response.body.id;assert.equal((await request('/projects/test-project')).status,404);
  assert.equal((await request('/api/admin/projects','POST',data)).status,409);
  assert.equal((await request('/api/admin/projects/'+id,'PUT',{...response.body,cover:'javascript:alert(1)'})).status,400);
  response=await request('/api/admin/projects/'+id,'PUT',{...response.body,published:true});assert.equal(response.status,200);
  assert.equal((await request('/api/admin/projects/'+id,'PUT',{...response.body,version:1})).status,409);
  assert.equal(response.body.content.en.sections.length,2);assert.equal((await request('/api/admin/projects/'+id,'PUT',{...response.body,content:{en:{title:'Invalid',sections:[{image:'javascript:alert(1)'}]}}})).status,400);const detail=await request('/projects/test-project');assert.match(detail.body,/Section &lt;one&gt;/);assert.match(detail.body,/src="https:\/\/example.com\/section.jpg"/);assert.ok(detail.body.indexOf('Section &lt;one&gt;')<detail.body.indexOf('Section two'));assert.match(detail.body,/Project &lt;script&gt;/);assert.match(detail.body,/<p>Second paragraph<\/p>/);
  assert.match((await request('/projects/test-project?lang=zh-CN')).body,/测试工程/);
  assert.match((await request('/projects?lang=es')).body,/test-project/);
  assert.match((await request('/')).body,/\/projects\/test-project/);
  assert.equal((await request('/api/admin/backup')).body.projects.length,5);
  assert.equal((await request('/api/admin/projects/'+id,'DELETE')).status,200);assert.equal((await request('/projects/test-project')).status,404);
 });
 await t.test('contact settings validate, persist and render safely',async()=>{
  assert.equal((await request('/api/admin/contacts','GET',undefined,false)).status,401);
  const current=(await request('/api/admin/contacts')).body;
  assert.equal((await request('/api/admin/contacts','PUT',{...current,accounts:[{platform:'facebook',name:'bad',value:'javascript:alert(1)'}]})).status,400);
  const saved=await request('/api/admin/contacts','PUT',{...current,email:'studio@example.com',accounts:[{platform:'facebook',name:'Studio <test>',value:'https://www.facebook.com/example'},{platform:'facebook',name:'Second account',value:''},{platform:'whatsapp',name:'Team',value:'+8613560050309'}]});
  assert.equal(saved.status,200);assert.equal(saved.body.accounts.length,3);assert.equal(saved.body.accounts[1].platform,'facebook');
  assert.equal((await request('/api/admin/contacts','PUT',current)).status,409);
  assert.equal((await request('/api/admin/contacts')).body.email,'studio@example.com');
  const home=(await request('/index-zh.html')).body;assert.match(home,/mailto:studio@example.com/);assert.match(home,/Studio &lt;test&gt;/);assert.ok(home.indexOf('Studio &lt;test&gt;')<home.indexOf('Second account'));assert.equal((await request('/api/admin/contacts','PUT',{...saved.body,accounts:[...saved.body.accounts].reverse()})).status,200);const reordered=(await request('/')).body;assert.ok(reordered.indexOf('Second account')<reordered.indexOf('Studio &lt;test&gt;'));const fresh=(await request('/api/admin/contacts')).body;assert.equal((await request('/api/admin/contacts','PUT',{...fresh,accounts:[]})).status,200);assert.equal((await request('/api/admin/contacts')).body.accounts.length,0);
  assert.equal((await request('/api/admin/backup')).body.contacts.email,'studio@example.com');
 });
 await t.test('password rotation invalidates prior sessions',async()=>{
  assert.equal((await request('/api/admin/password','PUT',{current:password,next:'1234567'})).status,400);
  assert.equal((await request('/api/admin/password','PUT',{current:password,next:'Test9384'})).status,200);
  assert.equal((await request('/api/admin/session')).status,401);
 });
});
