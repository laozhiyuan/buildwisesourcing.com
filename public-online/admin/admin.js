'use strict';
const $=id=>document.getElementById(id);
let csrf='',currentView='inquiries',pageData=null,dirty=false,currentLead=null,leadPage=1,leadResult=null,rows=[],requestId=0;
let bannerData=null,bannerDirty=false,bannerBusy=false;
const names={banner:'首页提示栏',inquiries:'客户询盘',content:'页面内容',projects:'项目管理',appearance:'图片更换与外观',contacts:'邮箱与社交账号',settings:'账户与备份'};
const statusNames={new:'新询盘',contacted:'已联系',qualified:'有效商机',closed:'已结束',spam:'垃圾信息'};
const localeNames={en:'英语','zh-CN':'中文',ar:'阿拉伯语',fr:'法语',es:'西班牙语'};
const formatDate=s=>new Date(s).toLocaleString('zh-CN',{hour12:false});
function node(tag,text,className){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(className)e.className=className;return e;}
function notice(text,error=false){$('notice').textContent=text;$('notice').classList.toggle('error',error);}
function fail(e){notice(e.message||'操作失败，请重试。',true);}
async function api(url,options={}){
 const headers={'Content-Type':'application/json',...options.headers};if(options.method&&options.method!=='GET')headers['X-CSRF-Token']=csrf;
 const response=await fetch(url,{...options,headers});const data=await response.json();
 if(!response.ok){if(response.status===401){showLogin();}throw Error(data.error||'请求失败。');}return data;
}
function showLogin(){$('app').hidden=true;$('login-view').hidden=false;csrf='';}
function showApp(user){csrf=user.csrf;$('account-name').textContent=user.username;$('login-view').hidden=true;$('app').hidden=false;}
async function activate(view){
 if(contactsBusy||bannerBusy)return;
 if(currentView==='banner'&&bannerDirty){if(!confirm('首页提示栏尚未保存，确认离开并放弃修改？'))return;bannerDirty=false;}
 if(currentView==='contacts'&&contactsDirty){if(!confirm('联系方式尚未保存，确认离开？'))return;contactsDirty=false;}
 if(currentView==='content'&&dirty&&view!=='content'&&!confirm('还有未保存的修改，确认离开？'))return;
 currentView=view;notice('');$('view-title').textContent=names[view];
 for(const key of Object.keys(names))$('view-'+key).hidden=key!==view;
 document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===view));
 try{if(view==='inquiries')await loadLeads();if(view==='content')await loadPage();if(view==='projects')await loadProjects();if(view==='appearance')await loadAppearance();if(view==='banner')await loadBanner();if(view==='contacts')await loadContacts();}catch(e){fail(e);}
}
$('login-form').addEventListener('submit',async e=>{e.preventDefault();const button=e.currentTarget.querySelector('button');button.disabled=true;$('login-error').textContent='';try{const user=await api('/api/login',{method:'POST',body:JSON.stringify({username:$('username').value,password:$('password').value})});$('password').value='';showApp(user);await activate('inquiries');}catch(error){$('login-error').textContent=error.message;}finally{button.disabled=false;}});
document.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>activate(b.dataset.view)));
$('logout').addEventListener('click',async()=>{if(contactsBusy||bannerBusy)return;if((dirty||contactsDirty||bannerDirty)&&!confirm('有未保存内容，确认退出？'))return;try{await api('/api/admin/logout',{method:'POST',body:'{}'});dirty=false;contactsDirty=false;bannerDirty=false;showLogin();}catch(e){fail(e);}});
function filterQuery(){const q=new URLSearchParams();if($('lead-query').value.trim())q.set('q',$('lead-query').value.trim());if($('lead-filter').value)q.set('status',$('lead-filter').value);return q;}
async function loadLeads(){
 const query=filterQuery();query.set('page',leadPage);const ticket=++requestId;const data=await api('/api/admin/inquiries?'+query);if(ticket!==requestId)return;
 leadResult=data;rows=data.items;const counts=Object.fromEntries(data.counts.map(c=>[c.status,c.n]));$('new-count').textContent=counts.new?'('+counts.new+')':'';
 $('stats').replaceChildren();for(const[label,value]of [['全部询盘',data.counts.reduce((s,c)=>s+c.n,0)],['待联系',counts.new||0],['有效商机',counts.qualified||0]]){const card=node('div',undefined,'stat');card.append(node('strong',String(value)),node('span',label));$('stats').append(card);}
 const body=$('lead-table');body.replaceChildren();if(!rows.length){const td=node('td','暂无符合条件的客户询盘。','empty');td.colSpan=6;const tr=node('tr');tr.append(td);body.append(tr);}
 for(const row of rows){const tr=node('tr');const customer=node('td');customer.append(node('strong',row.name),node('small',row.company||'未填写公司'),node('small',row.email));const country=node('td');country.append(node('span',row.country),node('small',localeNames[row.locale]||row.locale));const requirement=node('td',row.requirements.length>80?row.requirements.slice(0,80)+'…':row.requirements);const state=node('td');state.append(node('span',statusNames[row.status],'badge'));const time=node('td',formatDate(row.created));const action=node('td');const button=node('button','查看 / 跟进','secondary');button.type='button';button.addEventListener('click',()=>openLead(row));action.append(button);tr.append(customer,country,requirement,state,time,action);body.append(tr);}
 $('lead-total').textContent='共 '+data.total+' 条';$('page-number').textContent=String(data.page);$('previous-page').disabled=data.page<=1;$('next-page').disabled=data.page*25>=data.total;
}
$('lead-search').addEventListener('submit',e=>{e.preventDefault();leadPage=1;loadLeads().catch(fail);});
$('lead-filter').addEventListener('change',()=>{leadPage=1;loadLeads().catch(fail);});
$('previous-page').addEventListener('click',()=>{leadPage=Math.max(1,leadPage-1);loadLeads().catch(fail);});
$('next-page').addEventListener('click',()=>{leadPage++;loadLeads().catch(fail);});
$('export-leads').addEventListener('click',()=>{location.href='/api/admin/inquiries.csv?'+filterQuery();});
function openLead(row){currentLead=row;const details=$('lead-details');details.replaceChildren();const grid=node('div',undefined,'detail-grid');for(const[label,value]of [['姓名',row.name],['工作邮箱',row.email],['公司',row.company||'未填写'],['国家 / 地区',row.country],['来源语言',localeNames[row.locale]],['提交时间',formatDate(row.created)]]){const item=node('div');item.append(node('small',label),node('span',value));grid.append(item);}const email=node('a','使用邮件客户端联系客户 ↗');email.href='mailto:'+encodeURIComponent(row.email);details.append(grid,email,node('h3','采购需求'),node('div',row.requirements,'requirement'));$('lead-status').value=row.status;$('lead-notes').value=row.notes;$('lead-dialog').showModal();}
$('close-dialog').addEventListener('click',()=>$('lead-dialog').close());
$('lead-edit').addEventListener('submit',async e=>{e.preventDefault();try{await api('/api/admin/inquiries/'+currentLead.id,{method:'PUT',body:JSON.stringify({status:$('lead-status').value,notes:$('lead-notes').value,version:currentLead.version})});$('lead-dialog').close();notice('跟进记录已保存。');await loadLeads();}catch(error){alert(error.message);}});
$('delete-lead').addEventListener('click',async()=>{if(!confirm('将永久删除该客户询盘及备注，确定继续？'))return;try{await api('/api/admin/inquiries/'+currentLead.id,{method:'DELETE'});$('lead-dialog').close();notice('记录已删除。');await loadLeads();}catch(e){alert(e.message);}});
async function loadPage(){
 const locale=$('content-locale').value;const data=await api('/api/admin/pages/'+locale);pageData=data;dirty=false;
 const groups=[...new Set(data.fields.map(f=>f.group))];$('content-group').replaceChildren(new Option('全部板块',''),...groups.map(g=>new Option(g,g)));$('field-search').value='';updatePageStatus();renderFields();
}
function updatePageStatus(){$('page-status').textContent='版本 '+pageData.version+' · '+(pageData.hasUnpublished?'有未发布草稿':'与已发布内容一致')+' · 更新于 '+formatDate(pageData.updated);$('dirty-status').textContent=dirty?'有未保存修改':'';}
function renderFields(){
 if(!pageData)return;const group=$('content-group').value,search=$('field-search').value.toLowerCase();const fields=pageData.fields.filter(f=>(!group||f.group===group)&&(!search||f.label.toLowerCase().includes(search)||pageData.values[f.id].toLowerCase().includes(search)));
 const container=$('content-fields');container.replaceChildren();for(const field of fields){const card=node('div',undefined,'field-card');const label=node('label');label.append(node('div',field.group+' · #'+field.id+' · '+({text:'文字',link:'链接',image:'图片'}[field.type]),'field-meta'),node('span',field.label));const input=document.createElement(field.type==='text'?'textarea':'input');input.value=pageData.values[field.id];input.dir=['ar'].includes(pageData.locale)&&field.type==='text'?'rtl':'ltr';input.maxLength=field.type==='text'?12000:2000;if(input.tagName==='TEXTAREA')input.rows=Math.min(10,Math.max(2,Math.ceil(input.value.length/65)));input.addEventListener('input',()=>{pageData.values[field.id]=input.value;dirty=true;updatePageStatus();});label.append(input);card.append(label);container.append(card);}$('field-count').textContent='当前显示 '+fields.length+' / '+pageData.fields.length+' 个可编辑字段';
}
$('content-locale').addEventListener('change',async()=>{if(dirty&&!confirm('有未保存内容，确认切换语言？')){$('content-locale').value=pageData.locale;return;}loadPage().catch(fail);});
$('content-group').addEventListener('change',renderFields);$('field-search').addEventListener('input',renderFields);
async function savePage(){
 if(!pageData)return;if(!dirty){notice('草稿已是最新。');return;}
 const target=pageData,snapshot=JSON.stringify(target.values);
 const data=await api('/api/admin/pages/'+target.locale,{method:'PUT',body:JSON.stringify({version:target.version,values:JSON.parse(snapshot)})});
 if(pageData!==target)return;
 pageData.version=data.version;pageData.hasUnpublished=true;pageData.updated=new Date().toISOString();dirty=JSON.stringify(pageData.values)!==snapshot;updatePageStatus();
 if(dirty)throw Error('保存期间有新的修改，请再次保存后预览或发布。');
 notice('草稿已保存，访客页面尚未改变。');
}
$('save-page').addEventListener('click',()=>savePage().catch(fail));$('save-page-bottom').addEventListener('click',()=>savePage().catch(fail));
$('preview-page').addEventListener('click',async()=>{const preview=window.open('about:blank','buildwise-preview');try{await savePage();if(preview)preview.location.href='/preview?lang='+pageData.locale;else notice('预览窗口被浏览器拦截，请允许弹窗后重试。',true);}catch(e){preview?.close();fail(e);}});
$('publish-page').addEventListener('click',async()=>{if(!confirm('确认发布当前语言内容？访客刷新后将看到修改。'))return;try{await savePage();const data=await api('/api/admin/pages/'+pageData.locale+'/publish',{method:'POST',body:JSON.stringify({version:pageData.version})});pageData.version=data.version;pageData.hasUnpublished=false;pageData.updated=new Date().toISOString();updatePageStatus();notice('当前语言已发布。其他语言保持不变。');}catch(e){fail(e);}});
$('revert-page').addEventListener('click',async()=>{if(!confirm('放弃此语言的草稿修改，恢复为当前已发布内容？'))return;try{await api('/api/admin/pages/'+pageData.locale+'/revert',{method:'POST',body:JSON.stringify({version:pageData.version})});await loadPage();notice('已恢复已发布内容。');}catch(e){fail(e);}});
function imagePreview(id,url){$(id).hidden=!url;if(url)$(id).src=url;else $(id).removeAttribute('src');}
async function loadBanner(){
 const data=await api('/api/admin/homepage-banner');if(currentView!=='banner')return;bannerData=data;bannerDirty=false;renderBanner();
}
function renderBanner(){
 $('banner-url').value=bannerData.url;const container=$('banner-fields');container.replaceChildren();
 for(const [locale,values] of Object.entries(bannerData.locales)){
  const card=node('div',undefined,'panel');card.append(node('h3',localeNames[locale]));
  for(const [key,title,max] of [['slogan','提示语',300],['label','链接文字',500]]){const label=node('label',title),input=node('textarea');input.id='banner-'+locale+'-'+key;input.value=values[key];input.rows=2;input.maxLength=max;input.required=true;input.dir=locale==='ar'?'rtl':'ltr';input.addEventListener('input',()=>{values[key]=input.value;bannerDirty=true;});label.append(input);card.append(label);}container.append(card);
 }
}
$('banner-url').addEventListener('input',()=>{if(bannerData){bannerData.url=$('banner-url').value;bannerDirty=true;}});
$('banner-form').addEventListener('submit',async e=>{e.preventDefault();if(bannerBusy||!bannerData)return;bannerBusy=true;$('banner-form').inert=true;try{bannerData=await api('/api/admin/homepage-banner',{method:'PUT',body:JSON.stringify(bannerData)});bannerDirty=false;renderBanner();notice('首页提示栏已保存，刷新前台即可看到新文字和链接。');}catch(error){fail(error);}finally{bannerBusy=false;$('banner-form').inert=false;}});
async function loadAppearance(){const data=await api('/api/admin/appearance');for(const key of ['primary','background','accent','fontScale','logo','heroImage'])$(key).value=data[key];for(const key of ['logo','heroImage'])imagePreview(key+'-preview',data[key]);}
$('appearance-form').addEventListener('submit',async e=>{e.preventDefault();try{const data=Object.fromEntries(['primary','background','accent','logo','heroImage'].map(k=>[k,$(k).value.trim()]));data.fontScale=Number($('fontScale').value);await api('/api/admin/appearance',{method:'PUT',body:JSON.stringify(data)});notice('外观已应用至全部语言页面。');}catch(error){fail(error);}});
for(const key of ['logo','heroImage']){ $(key).addEventListener('input',()=>imagePreview(key+'-preview',$(key).value));$(key+'-file').addEventListener('change',async e=>{const file=e.target.files[0];if(!file)return;try{const result=await uploadImage(file);$(key).value=result.url;imagePreview(key+'-preview',result.url);notice('图片已上传。点击“保存并应用外观”后生效。');}catch(error){fail(error);}finally{e.target.value='';}});}
async function uploadImage(file){if(file.size>5*1024*1024)throw Error('图片不能超过5MB。');const data=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result).split(',')[1]);r.onerror=()=>reject(Error('无法读取图片。'));r.readAsDataURL(file);});return api('/api/admin/media',{method:'POST',body:JSON.stringify({data})});}
let editingProject=null,projectLanguage='en',projectDirty=false,projectBusy=false;
async function loadProjects(){const items=await api('/api/admin/projects');const container=$('project-list');container.replaceChildren();for(const item of items){const card=node('div',undefined,'project-admin-card');if(item.cover){const img=node('img');img.src=item.cover;img.alt='';card.append(img);}const content=node('div');content.append(node('h3',item.content['zh-CN']?.title||item.content.en?.title||item.slug),node('p',(item.published?'已发布':'草稿')+' · /projects/'+item.slug+' · 排序 '+item.position));const actions=node('div',undefined,'toolbar'),button=node('button','编辑项目','secondary');button.type='button';button.addEventListener('click',()=>openProject(item));actions.append(button);const remove=node('button','删除项目','danger');remove.type='button';remove.setAttribute('aria-label','删除项目：'+(item.content['zh-CN']?.title||item.content.en?.title||item.slug));remove.addEventListener('click',async()=>{const title=item.content['zh-CN']?.title||item.content.en?.title||item.slug;if(!confirm('确定删除“'+title+'”？首页及项目总览将同时移除，该项目网址也将失效。此操作无法撤销。'))return;remove.disabled=true;try{await api('/api/admin/projects/'+item.id,{method:'DELETE'});await loadProjects();notice('项目已删除。');}catch(e){remove.disabled=false;fail(e);}});actions.append(remove);if(item.published){const link=node('a','查看页面 ↗');link.href='/projects/'+item.slug+'?lang=zh-CN';link.target='_blank';link.rel='noopener';actions.append(link);}content.append(actions);card.append(content);container.append(card);}if(!items.length)container.append(node('p','暂无项目，点击“新增项目”添加。'));}
function rememberProjectLanguage(){editingProject.content[projectLanguage]={...editingProject.content[projectLanguage],...Object.fromEntries(['title','category','summary','body'].map(k=>[k,$('project-'+k).value]))};}
function showProjectLanguage(){const c=editingProject.content[projectLanguage]||{};for(const k of ['title','category','summary','body']){$('project-'+k).value=c[k]||'';$('project-'+k).dir=projectLanguage==='ar'?'rtl':'ltr';}renderSections();}
function renderGallery(){const container=$('project-gallery');container.replaceChildren();editingProject.gallery.forEach((item,index)=>{const row=node('div',undefined,'gallery-edit');const img=node('img');img.src=item.url;img.alt=item.caption;const label=node('label','图片说明'),input=node('input');input.value=item.caption;input.maxLength=500;input.addEventListener('input',()=>{item.caption=input.value;projectDirty=true;});label.append(input);const remove=node('button','移除此图','quiet');remove.type='button';remove.addEventListener('click',()=>{editingProject.gallery.splice(index,1);projectDirty=true;renderGallery();});row.append(img,label,remove);container.append(row);});}
function openProject(item){editingProject=item?structuredClone(item):{slug:'',position:0,published:false,cover:'',gallery:[],content:{}};projectLanguage='en';projectDirty=false;$('project-locale').value='en';$('project-dialog-title').textContent=item?'编辑项目':'新增项目';for(const k of ['slug','position','cover'])$('project-'+k).value=editingProject[k];$('project-published').value=String(editingProject.published);$('delete-project').hidden=!item;$('project-feedback').textContent='';showProjectLanguage();imagePreview('project-cover-preview',editingProject.cover);renderGallery();$('project-dialog').showModal();}
$('new-project').addEventListener('click',()=>openProject());
function closeProject(){if(projectBusy)return;if(projectDirty&&!confirm('项目修改尚未保存，确认关闭？'))return;$('project-dialog').close();projectDirty=false;}
$('close-project').addEventListener('click',closeProject);$('project-dialog').addEventListener('cancel',e=>{e.preventDefault();closeProject();});
$('project-form').addEventListener('input',()=>{projectDirty=true;});
$('project-locale').addEventListener('change',()=>{rememberProjectLanguage();projectLanguage=$('project-locale').value;showProjectLanguage();});
$('project-cover').addEventListener('input',()=>imagePreview('project-cover-preview',$('project-cover').value));
async function projectUpload(input,work){if(projectBusy)return;projectBusy=true;$('project-form').inert=true;$('save-project').disabled=true;input.disabled=true;$('project-feedback').textContent='图片上传中……';try{await work();projectDirty=true;$('project-feedback').textContent='图片已上传，保存项目后生效。';}catch(e){$('project-feedback').textContent=e.message;}finally{projectBusy=false;$('project-form').inert=false;input.disabled=false;input.value='';$('save-project').disabled=false;}}
$('project-cover-file').addEventListener('change',e=>{const file=e.target.files[0];if(file)projectUpload(e.target,async()=>{const result=await uploadImage(file);$('project-cover').value=result.url;imagePreview('project-cover-preview',result.url);});});
$('project-gallery-file').addEventListener('change',e=>{const files=[...e.target.files];if(files.length)projectUpload(e.target,async()=>{if(files.length+editingProject.gallery.length>30)throw Error('最多添加30张项目图片。');for(const file of files){const result=await uploadImage(file);editingProject.gallery.push({url:result.url,caption:''});renderGallery();}});});
$('project-form').addEventListener('submit',async e=>{e.preventDefault();if(projectBusy)return;projectBusy=true;$('project-form').inert=true;$('save-project').disabled=true;rememberProjectLanguage();const d={...editingProject,slug:$('project-slug').value.trim(),position:Number($('project-position').value),published:$('project-published').value==='true',cover:$('project-cover').value.trim()};try{await api('/api/admin/projects'+(d.id?'/'+d.id:''),{method:d.id?'PUT':'POST',body:JSON.stringify(d)});projectDirty=false;$('project-dialog').close();await loadProjects();notice('项目已保存。'+(d.published?'前台页面已更新。':'当前为草稿，访客不可见。'));}catch(error){$('project-feedback').textContent=error.message;}finally{projectBusy=false;$('project-form').inert=false;$('save-project').disabled=false;}});
$('delete-project').addEventListener('click',async()=>{if(projectBusy||!confirm('确定删除此项目？首页及项目总览将同时移除，该项目网址也将失效。'))return;try{await api('/api/admin/projects/'+editingProject.id,{method:'DELETE'});projectDirty=false;$('project-dialog').close();await loadProjects();notice('项目已删除。');}catch(e){$('project-feedback').textContent=e.message;}});
$('password-form').addEventListener('submit',async e=>{e.preventDefault();if($('next-password').value!==$('confirm-password').value)return fail(Error('两次新密码不一致。'));try{await api('/api/admin/password',{method:'PUT',body:JSON.stringify({current:$('current-password').value,next:$('next-password').value})});e.target.reset();dirty=false;showLogin();$('login-error').textContent='密码已修改，请重新登录。';}catch(error){fail(error);}});
$('backup').addEventListener('click',()=>{location.href='/api/admin/backup';});
window.addEventListener('beforeunload',e=>{if(dirty||projectDirty||projectBusy){e.preventDefault();e.returnValue='';}});
(async()=>{try{const user=await api('/api/admin/session');showApp(user);await activate('inquiries');}catch{showLogin();}})();

let contactsData;
const socialPlatforms={whatsapp:'WhatsApp',linkedin:'LinkedIn',facebook:'Facebook',instagram:'Instagram'};
let contactsDirty=false,contactsBusy=false;
async function loadContacts(){contactsData=await api('/api/admin/contacts');contactsDirty=false;renderContacts();}
function renderContacts(){
 const container=$('contacts-fields');container.replaceChildren();
 const emailLabel=node('label','邮箱'),email=node('input');email.type='email';email.value=contactsData.email;email.maxLength=2000;email.addEventListener('input',()=>{contactsData.email=email.value;contactsDirty=true;});emailLabel.append(email);container.append(emailLabel);
 contactsData.accounts.forEach((account,index)=>{
  const card=node('div',undefined,'section-editor');card.append(node('h3','社交账号 '+(index+1)));
  const label=node('label','平台'),select=node('select');for(const [value,title] of Object.entries(socialPlatforms))select.append(new Option(title,value));select.value=account.platform;select.addEventListener('change',()=>{account.platform=select.value;contactsDirty=true;renderContacts();});label.append(select);card.append(label);
  for(const [key,title] of [['name','账号名称'],['value',account.platform==='whatsapp'?'号码（含国家区号）':'主页链接（HTTPS，可留空）']]){const label=node('label',title),input=node('input');input.value=account[key]||'';input.maxLength=key==='name'?250:2000;if(key==='value'&&account.platform!=='whatsapp')input.type='url';input.addEventListener('input',()=>{account[key]=input.value;contactsDirty=true;});label.append(input);card.append(label);}
  const tools=node('div',undefined,'toolbar');for(const [title,offset] of [['上移',-1],['下移',1]]){const button=node('button',title,'secondary');button.type='button';button.disabled=index+offset<0||index+offset>=contactsData.accounts.length;button.addEventListener('click',()=>{const list=contactsData.accounts;[list[index],list[index+offset]]=[list[index+offset],list[index]];contactsDirty=true;renderContacts();});tools.append(button);}
  const remove=node('button','删除账号','quiet');remove.type='button';remove.addEventListener('click',()=>{if(!confirm('确认删除这个社交账号？保存后生效。'))return;contactsData.accounts.splice(index,1);contactsDirty=true;renderContacts();});tools.append(remove);card.append(tools);container.append(card);
 });
 const add=node('button','＋ 添加社交账号','secondary');add.type='button';add.addEventListener('click',()=>{contactsData.accounts.push({platform:'whatsapp',name:'',value:''});contactsDirty=true;renderContacts();});container.append(add);
}
$('contacts-form').addEventListener('submit',async e=>{e.preventDefault();if(contactsBusy)return;contactsBusy=true;$('contacts-form').inert=true;try{contactsData=await api('/api/admin/contacts',{method:'PUT',body:JSON.stringify(contactsData)});contactsDirty=false;renderContacts();notice('联系方式已保存，前台按当前顺序显示全部账号。');}catch(error){fail(error);}finally{contactsBusy=false;$('contacts-form').inert=false;}});
window.addEventListener('beforeunload',e=>{if(contactsDirty||bannerDirty||bannerBusy){e.preventDefault();e.returnValue='';}});
function projectSections(){const c=editingProject.content[projectLanguage]||= {};return c.sections||= [];}
function renderSections(){const container=$('project-sections');container.replaceChildren();const sections=projectSections();sections.forEach((section,index)=>{const card=node('div',undefined,'section-editor');card.append(node('h4','段落 '+(index+1)));const label=node('label','段落文字'),input=node('textarea');input.rows=5;input.maxLength=10000;input.value=section.text||'';input.dir=projectLanguage==='ar'?'rtl':'ltr';input.addEventListener('input',()=>{section.text=input.value;projectDirty=true;});label.append(input);card.append(label);const preview=node('img');preview.className='image-preview';preview.hidden=!section.image;if(section.image)preview.src=section.image;preview.alt='段落图片预览';card.append(preview);for(const [key,title] of [['image','图片地址（可留空）'],['caption','图片说明']]){const label=node('label',title),input=node('input');input.value=section[key]||'';input.maxLength=key==='image'?2000:500;input.addEventListener('input',()=>{section[key]=input.value;projectDirty=true;if(key==='image'){preview.hidden=!input.value;preview.src=input.value;}});label.append(input);card.append(label);}const upload=node('input');upload.type='file';upload.accept='image/png,image/jpeg,image/webp';const uploadLabel=node('label','上传 / 更换本段图片');uploadLabel.append(upload);card.append(uploadLabel);upload.addEventListener('change',()=>{const file=upload.files[0];if(file)projectUpload(upload,async()=>{section.image=(await uploadImage(file)).url;renderSections();});});const tools=node('div',undefined,'toolbar');for(const [title,offset] of [['上移',-1],['下移',1]]){const button=node('button',title,'secondary');button.type='button';button.disabled=index+offset<0||index+offset>=sections.length;button.addEventListener('click',()=>{[sections[index],sections[index+offset]]=[sections[index+offset],sections[index]];projectDirty=true;renderSections();});tools.append(button);}const remove=node('button','删除段落','quiet');remove.type='button';remove.addEventListener('click',()=>{if((section.text||section.image)&&!confirm('确认删除此段落及其配图？'))return;sections.splice(index,1);projectDirty=true;renderSections();});tools.append(remove);card.append(tools);container.append(card);});}
$('add-project-section').addEventListener('click',()=>{const sections=projectSections();if(sections.length>=30)return alert('每种语言最多30个段落。');sections.push({text:'',image:'',caption:''});projectDirty=true;renderSections();});
