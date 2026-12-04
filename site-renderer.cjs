'use strict';
const fs = require('node:fs');
const path = require('node:path');
const escape = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// The local server and static exporter use the same published-page renderer.
module.exports = function createRenderer({ROOT, db, projects, getSetting, templates}) {
 return function render(locale, draft = false) {
  const row = db.prepare('SELECT draft,published FROM pages WHERE locale=?').get(locale);
  if (!row) throw Error('Missing page: ' + locale);
  const values = JSON.parse(row[draft ? 'draft' : 'published']);
  let html = (templates?.[locale] ?? fs.readFileSync(path.join(ROOT,'cms',locale+'.html'),'utf8')).replace(/__BW_FIELD_(\d+)__/g, (_, id) => escape(values[id] ?? ''));
  const settings = getSetting('appearance');
  if (!settings) throw Error('Missing appearance settings');
  const appearance = `<style>:root{--ink:${settings.primary};--paper:${settings.background};--lime:${settings.accent}}body{zoom:${settings.fontScale}}.dark,.button,.compare thead,.example-badge,.reason-card.design-reason{background:${settings.primary}}body,header{background:${settings.background}}.saving{background:${settings.accent}}</style>`;
  html = html.replace('</head>',appearance+'<script src="/language.js"></script></head>');
  if (settings.logo) html = html.replace(/<span class="mark"[^>]*>[\s\S]*?<\/span>/,`<img class="custom-logo" src="${escape(settings.logo)}" alt="BuildWise" style="width:44px;height:44px;object-fit:contain">`);
  if (settings.heroImage) html = html.replace('class="drawing"','class="drawing custom-hero"').replace(/<svg viewBox="0 0 500 400"[\s\S]*?<\/svg>/,`<img src="${escape(settings.heroImage)}" alt="" style="width:100%;height:400px;object-fit:cover;display:block;margin-top:30px">`);
  return require('./studio-pages.cjs').decorate(require('./contacts.cjs')(projects.home(html,locale),locale,getSetting('contacts')),locale,'/',getSetting('homepageBanner'));
 };
};
