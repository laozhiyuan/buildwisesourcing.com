'use strict';
const content = require('./content/studio-update.json');
const analytics = require('./analytics.cjs');
const seo = require('./seo.cjs');
const escape = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const home = {en:'index.html','zh-CN':'index-zh.html',fr:'index-fr.html',es:'index-es.html',ar:'index-ar.html'};
const names = {en:'English','zh-CN':'中文',fr:'Français',es:'Español',ar:'العربية'};
function footer(locale) {
 const c=content[locale];
 return `<nav class="policy-links" aria-label="${escape(c.ui[4])}"><a href="/${home[locale]}#faq">${escape(c.ui[0])}</a><a href="/privacy?lang=${locale}">${escape(c.privacy[0])}</a><a href="/service-terms?lang=${locale}">${escape(c.terms[0])}</a>${analytics.preferenceButton(locale)}</nav>`;
}
function decorate(html,locale,route='/') {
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
module.exports={decorate,page};
