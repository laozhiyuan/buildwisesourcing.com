'use strict';
const measurementId='G-B0CJWP4355';
const analyticsCss=require('./critical-resources.json').analyticsCss;
const preferences={en:'Analytics preferences','zh-CN':'统计偏好',fr:'Préférences statistiques',es:'Preferencias de estadísticas',ar:'تفضيلات الإحصاءات'};
// Initialize the Google queue at the start of <head>. The consent controller
// loads the GA4 library and configures this ID only after the visitor agrees.
const bootstrap=`if(!window.__buildwiseGoogleTagReady){
 window.dataLayer=window.dataLayer||[];
 window.gtag=window.gtag||function(){window.dataLayer.push(arguments);};
 window.gtag('consent','default',{analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
 window.gtag('js',new Date());
 window.__buildwiseGoogleTagReady=true;
}`;
function decorate(html){
 if(html.includes('data-buildwise-analytics'))return html;
 const tags=`<script data-buildwise-analytics data-google-tag-id="${measurementId}" data-google-tag-src="https://www.googletagmanager.com/gtag/js?id=${measurementId}">${bootstrap}</script><script defer src="/analytics.js" data-buildwise-analytics data-measurement-id="${measurementId}"></script>`;
 return html.replace(/(<head\b[^>]*>)/i,(_,head)=>head+tags).replace('</head>',`<style data-buildwise-analytics>${analyticsCss}</style></head>`);
}
function strip(html){return html.replace(/<link\b[^>]*data-buildwise-analytics[^>]*>/g,'').replace(/<style\b[^>]*data-buildwise-analytics[^>]*>[\s\S]*?<\/style>/g,'').replace(/<script\b[^>]*data-buildwise-analytics[^>]*>[\s\S]*?<\/script>/g,'').replace(/<button\b[^>]*data-analytics-preferences[^>]*>[\s\S]*?<\/button>/g,'');}
function preferenceButton(locale){return `<button type="button" class="analytics-preferences" data-analytics-preferences>${preferences[locale]||preferences.en}</button>`;}
module.exports={decorate,strip,preferenceButton,measurementId};
