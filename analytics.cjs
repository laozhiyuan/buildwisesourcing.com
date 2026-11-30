'use strict';
const measurementId='G-B0CJWP4355';
const analyticsCss=require('./critical-resources.json').analyticsCss;
const preferences={en:'Analytics preferences','zh-CN':'统计偏好',fr:'Préférences statistiques',es:'Preferencias de estadísticas',ar:'تفضيلات الإحصاءات'};
function decorate(html){
 if(html.includes('data-buildwise-analytics'))return html;
 return html.replace('</head>',`<style data-buildwise-analytics>${analyticsCss}</style><script defer src="/analytics.js" data-buildwise-analytics data-measurement-id="${measurementId}"></script></head>`);
}
function strip(html){return html.replace(/<link\b[^>]*data-buildwise-analytics[^>]*>/g,'').replace(/<style\b[^>]*data-buildwise-analytics[^>]*>[\s\S]*?<\/style>/g,'').replace(/<script\b[^>]*data-buildwise-analytics[^>]*>[\s\S]*?<\/script>/g,'').replace(/<button\b[^>]*data-analytics-preferences[^>]*>[\s\S]*?<\/button>/g,'');}
function preferenceButton(locale){return `<button type="button" class="analytics-preferences" data-analytics-preferences>${preferences[locale]||preferences.en}</button>`;}
module.exports={decorate,strip,preferenceButton,measurementId};
