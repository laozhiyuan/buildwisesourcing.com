'use strict';
const content = require('./content/studio-update.json');
const analytics = require('./analytics.cjs');
const seo = require('./seo.cjs');
const escape = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const home = {en:'index.html','zh-CN':'index-zh.html',fr:'index-fr.html',es:'index-es.html',ar:'index-ar.html'};
const names = {en:'English','zh-CN':'中文',fr:'Français',es:'Español',ar:'العربية'};
const likesun = {
 en:['Better Thermal Frames. Greener Buildings.','Explore Aluminum–Polymer Co-extruded Curtain Walls, Windows & Doors','Opens in a new tab'],
 'zh-CN':['好隔热框架，成就绿色建筑。','了解铝塑共挤幕墙与门窗','在新标签页中打开'],
 fr:['Des cadres mieux isolés. Des bâtiments plus écologiques.','Découvrez les murs-rideaux, fenêtres et portes en aluminium-polymère coextrudé','Ouvre un nouvel onglet'],
 es:['Marcos con mejor aislamiento. Edificios más sostenibles.','Descubra muros cortina, ventanas y puertas de aluminio-polímero coextruido','Se abre en una pestaña nueva'],
 ar:['إطارات بعزل حراري أفضل. مبانٍ أكثر استدامة.','اكتشف الواجهات الستائرية والنوافذ والأبواب المصنوعة من الألومنيوم والبوليمر بالبثق المشترك','يفتح في علامة تبويب جديدة']
};
function bannerSettings(saved){
 return saved||{version:1,url:'https://likesun.buildwisesourcing.com',locales:Object.fromEntries(Object.entries(likesun).map(([locale,[slogan,label]])=>[locale,{slogan,label}]))};
}
function validateBanner(data,current,fail){
 if(!data||typeof data!=='object'||Array.isArray(data))fail(400,'提示栏内容无效。');
 if(data.version!==current.version)fail(409,'提示栏已被其他窗口更新，请重新打开后编辑。');
 const read=(value,max,title)=>{if(typeof value!=='string'||!value.trim()||value.trim().length>max)fail(400,title+'不能为空或超过'+max+'个字符。');return value.trim();};
 const url=read(data.url,2000,'跳转链接');
 try{const u=new URL(url);if(!['https:','http:'].includes(u.protocol)||u.username||u.password||/[\u0000-\u0020\u007f]/.test(url))throw Error();}catch{fail(400,'请输入完整的 HTTPS 或 HTTP 跳转链接。');}
 const locales={};for(const locale of Object.keys(likesun))locales[locale]={slogan:read(data.locales?.[locale]?.slogan,300,names[locale]+'提示语'),label:read(data.locales?.[locale]?.label,500,names[locale]+'链接文字')};
 return {version:current.version+1,url,locales};
}
function likesunBanner(html,locale,route,saved){
 if(!/^\/(?:index(?:-zh|-fr|-es|-ar)?\.html)?$/.test(route)||html.includes('data-likesun-banner'))return html;
 const settings=bannerSettings(saved),{slogan,label}=settings.locales[locale]||settings.locales.en,newTab=(likesun[locale]||likesun.en)[2];
 const banner=`<aside class="likesun-banner" data-likesun-banner lang="${locale}"${locale==='ar'?' dir="rtl"':''}><a class="wrap likesun-banner-link" href="${escape(settings.url)}" target="_blank" rel="noopener noreferrer" aria-label="${escape(slogan+' '+label+' · '+newTab)}"><strong>${escape(slogan)}</strong><span class="likesun-banner-product">${escape(label)} <span aria-hidden="true">↗</span></span></a></aside>`;
 const css=`<style data-likesun-banner-style>.likesun-banner{background:#e7eddd;color:#173831;border-bottom:1px solid #cbd7bd}.likesun-banner .likesun-banner-link{display:flex;align-items:center;justify-content:flex-end;gap:10px 20px;min-height:42px;padding-block:9px;color:inherit;text-decoration:none;font-family:inherit;font-size:12px;line-height:1.5}.likesun-banner-link strong{font-weight:650;font-size:13px;flex-shrink:0}.likesun-banner-product{text-align:end;text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:3px}.likesun-banner-product>span{display:inline-block;margin-inline-start:7px;text-decoration:none}.likesun-banner-link:hover{background:#dde7cf}.likesun-banner-link:focus-visible{outline:3px solid #173831;outline-offset:-3px}.likesun-banner[dir="rtl"] .likesun-banner-link{justify-content:flex-start}@media(max-width:1000px){.likesun-banner .likesun-banner-link{flex-direction:column;align-items:flex-start;justify-content:flex-start;gap:4px;padding-block:9px}.likesun-banner-product{text-align:start}}@media(max-width:650px){.likesun-banner .likesun-banner-link{font-size:11px;line-height:1.5;padding-block:9px;gap:3px}.likesun-banner-link strong{font-size:12px;flex-shrink:1}.likesun-banner-product{max-width:100%;overflow-wrap:break-word}}</style>`;
 return html.replace('</head>',css+'</head>').replace('</header>','</header>'+banner);
}
function footer(locale) {
 const c=content[locale];
 return `<nav class="policy-links" aria-label="${escape(c.ui[4])}"><a href="/${home[locale]}#faq">${escape(c.ui[0])}</a><a href="/privacy?lang=${locale}">${escape(c.privacy[0])}</a><a href="/service-terms?lang=${locale}">${escape(c.terms[0])}</a>${analytics.preferenceButton(locale)}</nav>`;
}
function decorate(html,locale,route='/',banner) {
 html=likesunBanner(html,locale,route,banner);
 html=seo.decorate(html,locale,route);
 const links=footer(locale);
 if(html.includes('class="footer-inner"')) return analytics.decorate(html.replace(/(<div class="wrap footer-inner">[\s\S]*?)(<\/div><\/footer>)/,`$1${links}$2`));
 return analytics.decorate(html.replace(/(<footer>)([\s\S]*?)(<\/footer>)/,`$1$2${links}$3`));
}
function page(route,locale,contacts) {
 const c=content[locale], p=route==='/privacy'?c.privacy:c.terms;
 const email=escape(contacts?.email||'laozhiyuan0309@gmail.com');
 const languages=Object.keys(home).map(l=>`<a href="${route}?lang=${l}" lang="${l}" hreflang="${l}"${l===locale?' aria-current="page"':''}>${names[l]}</a>`).join('');
 return analytics.decorate(seo.decorate(`<!doctype html><html lang="${locale}"${locale==='ar'?' dir="rtl"':''}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(p[0])} · BuildWise</title><meta name="description" content="${escape(p[1])}"><link rel="stylesheet" href="/visual-refinement.css"><link rel="icon" href="/favicon.svg"><script src="/language.js"></script></head><body class="policy-page"><header><div class="wrap policy-header"><a class="policy-brand" href="/${home[locale]}">BuildWise</a><a href="/${home[locale]}">← ${escape(c.ui[1])}</a></div></header><main class="wrap policy-main"><nav class="languages policy-languages" aria-label="Language">${languages}</nav><div class="eyebrow">BUILDWISE</div><h1>${escape(p[0])}</h1><p class="policy-intro">${escape(p[1])}</p><p class="policy-date">${escape(c.ui[2])} · 2026-11-30</p><article>${p[2].map(([a,b],i)=>`<section class="policy-clause"><h2><span aria-hidden="true">${String(i+1).padStart(2,'0')} / </span>${escape(a)}</h2><p>${escape(b)}</p></section>`).join('')}</article><aside class="policy-contact"><a href="mailto:${email}">${email}</a><a href="/${home[locale]}#contact">${escape(c.ui[3])} ↗</a></aside></main><footer class="wrap policy-footer"><span>© ${new Date().getFullYear()} BuildWise</span>${footer(locale)}</footer></body></html>`,locale,route));
}
module.exports={decorate,page,bannerSettings,validateBanner};
