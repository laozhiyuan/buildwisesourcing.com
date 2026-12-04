/* GA4: consent first, public production pages only, no contact values in events. */
(() => {
 'use strict';
 const script=document.currentScript,id=script?.dataset.measurementId;
 const hosts=new Set(['buildwisesourcing.com','www.buildwisesourcing.com']);
 if(!/^G-[A-Z0-9]+$/.test(id||'')||!hosts.has(location.hostname)||location.protocol!=='https:'||/^\/(?:admin(?:[/.]|$)|api(?:\/|$)|preview(?:\/|$))/.test(location.pathname))return;
 // language.js redirects these URLs; count only the final translated page.
 if(location.pathname==='/'||((location.pathname==='/projects'||location.pathname.startsWith('/projects/')||['/privacy','/service-terms'].includes(location.pathname))&&!new URL(location.href).searchParams.has('lang')))return;
 if(window.__buildwiseAnalytics)return;window.__buildwiseAnalytics=true;
 const language=document.documentElement.lang||'en';
 const copy={
  'zh-CN':['网站访问统计','允许使用 Google Analytics 了解页面访问和联系按钮点击情况吗？','允许统计','拒绝','隐私政策','已保存您的统计选择。'],
  en:['Website analytics','Allow Google Analytics to measure page visits and contact button clicks?','Allow analytics','Decline','Privacy policy','Your analytics choice has been saved.'],
  fr:['Statistiques du site','Autoriser Google Analytics à mesurer les visites et les clics de contact ?','Autoriser','Refuser','Confidentialité','Votre choix a été enregistré.'],
  es:['Estadísticas del sitio','¿Permitir que Google Analytics mida visitas y clics de contacto?','Permitir','Rechazar','Privacidad','Su elección se ha guardado.'],
  ar:['إحصاءات الموقع','هل تسمح لـ Google Analytics بقياس الزيارات ونقرات التواصل؟','السماح','الرفض','الخصوصية','تم حفظ اختيارك.']
 }[language]||['Website analytics','Allow Google Analytics to measure page visits and contact button clicks?','Allow analytics','Decline','Privacy policy','Your analytics choice has been saved.'];
 const key='buildwise.analyticsConsent.v1',maxAge=180*24*60*60*1000;
 let choice=null,loaded=false,pageSent=false,banner=null,returnFocus=null;
 try{const saved=JSON.parse(localStorage.getItem(key));if(['granted','denied'].includes(saved?.choice)&&Number.isFinite(saved.updatedAt)&&Date.now()-saved.updatedAt>=0&&Date.now()-saved.updatedAt<maxAge)choice=saved.choice;}catch{}
 const cleanLocation=()=>{const url=new URL(location.href);url.hash='';const lang=url.searchParams.get('lang');url.search='';if(['en','zh-CN','fr','es','ar'].includes(lang))url.searchParams.set('lang',lang);return url.href;};
 const cleanReferrer=()=>{try{const url=new URL(document.referrer);return url.origin;}catch{return '';}};
 const send=(...args)=>{if(choice==='granted'&&typeof window.gtag==='function')window.gtag(...args);};
 function enable(){
  window['ga-disable-'+id]=false;
  if(!loaded){
   window.dataLayer=window.dataLayer||[];
   window.gtag=window.gtag||function(){window.dataLayer.push(arguments);};
   if(!window.__buildwiseGoogleTagReady){
    window.gtag('consent','default',{analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
    window.gtag('js',new Date());
    window.__buildwiseGoogleTagReady=true;
   }
   window.gtag('consent','update',{analytics_storage:'granted'});
   window.gtag('config',id,{send_page_view:false,allow_google_signals:false,allow_ad_personalization_signals:false,page_location:cleanLocation(),page_referrer:cleanReferrer()});
   const tag=document.createElement('script');tag.async=true;tag.src='https://www.googletagmanager.com/gtag/js?id='+encodeURIComponent(id);tag.id='buildwise-ga4';document.head.append(tag);loaded=true;
  }else window.gtag('consent','update',{analytics_storage:'granted'});
  if(!pageSent){send('event','page_view',{page_location:cleanLocation(),page_referrer:cleanReferrer(),page_title:document.title,page_language:language});pageSent=true;}
 }
 function clearCookies(){
  const names=document.cookie.split(';').map(c=>c.trim().split('=')[0]).filter(n=>/^_ga(?:_|$)/.test(n));
  for(const name of names)for(const domain of ['',location.hostname,'.'+location.hostname,'.buildwisesourcing.com'])document.cookie=name+'=; Max-Age=0; Path=/; SameSite=Lax; Secure'+(domain?'; Domain='+domain:'');
 }
 function save(next){
  choice=next;try{localStorage.setItem(key,JSON.stringify({choice,updatedAt:Date.now()}));}catch{}
  if(choice==='granted')enable();else{window['ga-disable-'+id]=true;if(loaded)window.gtag('consent','update',{analytics_storage:'denied'});clearCookies();}
  if(banner)banner.hidden=true;if(returnFocus?.isConnected)returnFocus.focus();
 }
 function show(focus=false){
  if(!banner){
   banner=document.createElement('section');banner.className='analytics-notice';banner.setAttribute('role','region');banner.setAttribute('aria-label',copy[0]);banner.dir=language==='ar'?'rtl':'ltr';
   const text=document.createElement('p');text.textContent=copy[1]+' ';
   const link=document.createElement('a');link.href='/privacy?lang='+encodeURIComponent(language);link.textContent=copy[4];text.append(link);
   const buttons=document.createElement('div');buttons.className='analytics-actions';
   for(const [value,label]of [['granted',copy[2]],['denied',copy[3]]]){const button=document.createElement('button');button.type='button';button.textContent=label;button.className=value==='granted'?'analytics-accept':'analytics-decline';button.addEventListener('click',()=>save(value));buttons.append(button);}
   banner.append(text,buttons);document.body.append(banner);
  }
  banner.hidden=false;if(focus)banner.querySelector('button')?.focus();
 }
 document.addEventListener('click',event=>{
  const trigger=event.target.closest?.('[data-analytics-preferences]');
  if(trigger){returnFocus=trigger;show(true);return;}
  if(choice!=='granted')return;
  const link=event.target.closest?.('a[href]');if(!link)return;
  let platform='';try{const u=new URL(link.href,location.href);if(u.protocol==='mailto:')platform='email';else if(['wa.me','api.whatsapp.com'].includes(u.hostname))platform='whatsapp';else if(/(^|\.)linkedin\.com$/.test(u.hostname))platform='linkedin';else if(/(^|\.)facebook\.com$/.test(u.hostname))platform='facebook';else if(/(^|\.)instagram\.com$/.test(u.hostname))platform='instagram';}catch{return;}
  if(!platform)return;
  const cards=Array.from(document.querySelectorAll('.social-card')),position=cards.indexOf(link);
  send('event','contact_click',{contact_platform:platform,contact_position:position<0?'email':String(position+1),page_language:language,page_location:cleanLocation()});
 });
 if(choice==='granted')enable();else if(choice===null)show();
})();
