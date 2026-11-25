/* Run once to initialize the editable templates from the static website.
   Re-running deliberately requires --rebuild and does not overwrite published database content. */
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
let chromium;try{({chromium}=require('playwright'));}catch{({chromium}=require('C:/Users/18139/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));}
const messages={
 en:{submit:'Send inquiry',privacy:'We use the details you submit to respond to your inquiry and follow up on your project. Please do not include confidential drawings or sensitive personal information.',note:'Your inquiry will be sent to our team. Fields marked * are required.',sending:'Sending…',success:'Thank you. Your inquiry has been received. Our team will follow up using the contact details you provided.',failure:'Your inquiry could not be sent. Please check your connection and try again.',offline:'Please open the website through its server address to send your inquiry.'},
 'zh-CN':{submit:'提交采购需求',privacy:'我们使用您提交的信息回复咨询并跟进项目。请勿在此填写保密图纸内容或敏感个人信息。',note:'提交后，您的需求将发送至工作室后台。标有 * 的字段为必填项。',sending:'正在提交…',success:'您的需求已提交成功。我们将根据您提供的联系方式与您沟通。',failure:'提交未成功，请检查网络后重试。',offline:'请通过网站服务器地址打开页面后提交需求。'},
 fr:{submit:'Envoyer ma demande',privacy:'Les informations transmises servent à répondre à votre demande et à assurer le suivi de votre projet. Ne communiquez pas ici de plans confidentiels ni de données personnelles sensibles.',note:'Votre demande sera transmise à notre équipe. Les champs marqués * sont obligatoires.',sending:'Envoi en cours…',success:'Merci. Votre demande a bien été reçue. Nous vous recontacterons aux coordonnées indiquées.',failure:'Votre demande n’a pas pu être envoyée. Vérifiez votre connexion, puis réessayez.',offline:'Ouvrez le site à partir de son adresse serveur pour envoyer votre demande.'},
 es:{submit:'Enviar consulta',privacy:'Utilizamos los datos enviados para responder a su consulta y dar seguimiento al proyecto. No incluya planos confidenciales ni datos personales sensibles.',note:'Su consulta se enviará a nuestro equipo. Los campos con * son obligatorios.',sending:'Enviando…',success:'Gracias. Hemos recibido su consulta y nos pondremos en contacto a través de los datos facilitados.',failure:'No se pudo enviar la consulta. Revise su conexión e inténtelo de nuevo.',offline:'Abra el sitio desde la dirección del servidor para enviar su consulta.'},
 ar:{submit:'إرسال الاستفسار',privacy:'نستخدم المعلومات المرسلة للرد على استفساركم ومتابعة المشروع. يرجى عدم إدراج محتوى رسومات سرية أو بيانات شخصية حساسة هنا.',note:'سيُرسل استفساركم إلى فريقنا. الحقول المعلّمة بنجمة * إلزامية.',sending:'جارٍ الإرسال…',success:'شكراً لكم. تم استلام استفساركم وسنتواصل معكم عبر بيانات الاتصال المقدمة.',failure:'تعذّر إرسال الاستفسار. يرجى التحقق من الاتصال والمحاولة مجدداً.',offline:'يرجى فتح الموقع عبر عنوان الخادم لإرسال الاستفسار.'}
};
(async()=>{
 const dir=path.join(root,'cms');if(fs.existsSync(dir)&&!process.argv.includes('--rebuild'))throw Error('cms already exists; use --rebuild only if intentional.');fs.mkdirSync(dir,{recursive:true});
 const executablePath=process.env.BROWSER_PATH||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
 const browser=await chromium.launch({headless:true,executablePath});
 const page=await browser.newPage();
 for(const[locale,file]of Object.entries({en:'index.html','zh-CN':'index-zh.html',ar:'index-ar.html',fr:'index-fr.html',es:'index-es.html'})){
  await page.goto(require('node:url').pathToFileURL(path.join(root,file)).href);
  const result=await page.evaluate(({locale,message})=>{
   // Remove the legacy local-download behavior; the new shared client posts to the server.
   document.querySelectorAll('script:not([src])').forEach(e=>e.remove());
   const script=document.createElement('script');script.src='/site-client.js';script.defer=true;document.head.append(script);
   const form=document.getElementById('inquiry-form');form.querySelector('button[type=submit]').textContent=message.submit;
   document.querySelector('.preview-notice').textContent=message.privacy;document.querySelector('.form-note').textContent=message.note;
   for(const key of ['sending','success','failure','offline'])form.dataset[key]=message[key];
   const trap=document.createElement('div');trap.hidden=true;trap.setAttribute('aria-hidden','true');trap.innerHTML='<label>Website<input name="website" tabindex="-1" autocomplete="off"></label>';form.append(trap);
   const groups={navigation:'品牌与导航',hero:'首页首屏',strip:'首屏价值条','why-us':'我们的价值',services:'核心服务',example:'案例',experience:'工程经验',process:'合作流程',contact:'联系与询盘',footer:'页脚',head:'页面标题与搜索摘要'};
   function groupFor(e){if(e.closest('head'))return groups.head;if(e.closest('header'))return groups.navigation;if(e.closest('footer'))return groups.footer;const section=e.closest('section');if(section)return groups[section.id]||'材料与供应商';if(e.closest('.strip'))return groups.strip;return groups.hero;}
   const fields=[],values={};let index=0;
   const add=(type,element,value,label)=>{const id=String(index++);fields.push({id,type,group:groupFor(element),label:label||value.slice(0,95)});values[id]=value;return '__BW_FIELD_'+id+'__';};
   const walker=document.createTreeWalker(document.documentElement,NodeFilter.SHOW_TEXT);const nodes=[];
   while(walker.nextNode()){const n=walker.currentNode;if(!n.textContent.trim()||n.parentElement.closest('style,script,noscript')||n.parentElement.closest('[hidden]'))continue;nodes.push(n);}
   for(const node of nodes){const text=node.textContent;node.textContent=(text.match(/^\s*/)?.[0]||'')+add('text',node.parentElement,text.trim())+(text.match(/\s*$/)?.[0]||'');}
   for(const el of document.querySelectorAll('a[href],img,meta[name="description"],input[placeholder],textarea[placeholder],form')){
    const attributes=el.tagName==='A'?['href']:el.tagName==='IMG'?['src','alt']:el.tagName==='META'?['content']:el.tagName==='FORM'?['data-sending','data-success','data-failure','data-offline']:['placeholder'];
    for(const attr of attributes){const value=el.getAttribute(attr);if(value===null||!value.trim())continue;const type=attr==='href'?'link':attr==='src'?'image':'text';const label=({href:'链接地址',src:'图片地址',alt:'图片替代文字',content:'搜索摘要',placeholder:'输入框提示','data-sending':'提交中提示','data-success':'提交成功提示','data-failure':'提交失败提示','data-offline':'离线提示'})[attr];el.setAttribute(attr,add(type,el,value,label+(attr==='href'?' · '+(el.textContent.match(/__BW_FIELD_(\d+)__/)?.[1] ? values[el.textContent.match(/__BW_FIELD_(\d+)__/)[1]] :value):'')));}
   }
   return {html:'<!doctype html>\n'+document.documentElement.outerHTML,fields,values,locale};
  },{locale,message:messages[locale]});
  fs.writeFileSync(path.join(dir,locale+'.html'),result.html);fs.writeFileSync(path.join(dir,locale+'.json'),JSON.stringify({locale,fields:result.fields,values:result.values},null,2));console.log(locale+': '+result.fields.length+' editable fields');
 }
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
