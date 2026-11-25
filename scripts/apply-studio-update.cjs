'use strict';
// Run once after taking a full version backup. Existing project/contact data is preserved.
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const ROOT = path.resolve(__dirname, '..');
const copy = require('../content/studio-update.json');
const db = new DatabaseSync(path.join(ROOT, 'data/buildwise.sqlite'));
const files = {en:'index.html','zh-CN':'index-zh.html',fr:'index-fr.html',es:'index-es.html',ar:'index-ar.html'};
if(db.prepare("SELECT value FROM settings WHERE key='studioUpdate20261118'").get()) throw Error('Update already applied');
db.exec('BEGIN IMMEDIATE');
try {
 for(const [locale,c] of Object.entries(copy)) {
  const schemaPath=path.join(ROOT,'cms',locale+'.json'), templatePath=path.join(ROOT,'cms',locale+'.html');
  const schema=JSON.parse(fs.readFileSync(schemaPath,'utf8'));
  const row=db.prepare('SELECT * FROM pages WHERE locale=?').get(locale);
  const published=JSON.parse(row.published),draft=JSON.parse(row.draft);
  let html=fs.readFileSync(templatePath,'utf8'),next=Math.max(...schema.fields.map(f=>+f.id))+1;
  const field=(value,group='工作室与结构咨询',type='text')=>{
   const id=String(next++);schema.fields.push({id,type,group,label:value.slice(0,70)});
   schema.values[id]=value;published[id]=value;draft[id]=value;return '__BW_FIELD_'+id+'__';
  };
  const replaceSection=(pattern,replacement)=>{if(!pattern.test(html))throw Error('Missing section '+locale+' '+pattern);html=html.replace(pattern,replacement);};
  const heading=(eyebrow,a,b,intro,group)=>`<div class="section-head"><div><div class="eyebrow">${field(eyebrow,group)}</div><h2>${field(a,group)}<br>${field(b,group)}</h2></div><p>${field(intro,group)}</p></div>`;
  // Keep the existing headline and montage. Replace the purchasing-only introduction.
  html=html.replace(/(<div class="hero"><div><div class="eyebrow"><span class="dot"><\/span>)[\s\S]*?(<\/div><h1>)/,`$1 ${field(c.hero[0],'首屏介绍')}$2`);
  html=html.replace(/(<p class="lead">)[\s\S]*?(<\/p><p class="hero-detail">)[\s\S]*?(<\/p><div class="actions">)/,(_,a,b,d)=>`${a}<strong class="studio-name">${field(locale==='zh-CN'?'劳智源建筑顾问工作室':'BuildWise','首屏介绍')}</strong> ${field(c.hero[1],'首屏介绍')}${b}${field(c.hero[2],'首屏介绍')}${d}`);
  html=html.replace(/<div class="hero-note">[\s\S]*?<\/div>/,`<div class="hero-note">${field(c.hero[3],'首屏介绍')}</div>`);
  // Replace the long, repeated capability explanations with a short experience band.
  replaceSection(/<section class="why-section" id="why-us">[\s\S]*?<\/section>/,
   `<section class="why-section studio-value-section" id="why-us"><div class="wrap"><div class="studio-value"><div><div class="eyebrow">${field(c.why[3])}</div><h2>${field(c.why[4])}<br>${field(c.why[5])}</h2></div><div><p>${field(c.why[6])}</p><p class="studio-value-note"><strong>${field(c.why[7])}</strong> ${field(c.why[8])}</p></div></div></div></section>`);
  replaceSection(/<section id="services">[\s\S]*?<\/section>/,
   `<section id="services"><div class="wrap">${heading(...c.services.slice(0,4),'服务范围')}<div class="services studio-services">${c.services[4].map(([title,body],i)=>`<article class="service"><span class="num">${String(i+1).padStart(2,'0')}</span><h3>${field(title,'服务范围')}</h3><p>${field(body,'服务范围')}</p></article>`).join('')}</div></div></section>`);
  const e=c.experience;
  replaceSection(/(<div class="wrap experience">)[\s\S]*?(<div><div class="projects">)/,
   `$1<div><div class="eyebrow">${field(e[0],'工作室与工程经验')}</div><h2>${field(e[1],'工作室与工程经验')}<br>${field(e[2],'工作室与工程经验')}</h2><p>${field(e[3],'工作室与工程经验')}</p><p>${field(e[4],'工作室与工程经验')}</p></div>$2`);
  html=html.replace(/(<p class="caption project-experience-note">)[\s\S]*?(<\/p>)/,`$1${field(e[5],'工作室与工程经验')}$2`);
  const m=c.materials;
  replaceSection(/<section><div class="wrap materials">[\s\S]*?<\/section>/,
   `<section><div class="wrap materials"><div><div class="eyebrow">${field(m[0],'合作范围')}</div><h2>${field(m[1],'合作范围')}<br>${field(m[2],'合作范围')}</h2><p class="lead">${field(m[3],'合作范围')}</p><p class="scope-note">${field(m[4],'合作范围')}</p></div><div><span class="pill">${field(m[5],'合作范围')}</span><div class="material-list">${m[6].map(([a,b])=>`<div class="material-item"><h3>${field(a,'合作范围')}</h3><p>${field(b,'合作范围')}</p></div>`).join('')}</div></div></div></section>`);
  const p=c.process;
  replaceSection(/<section id="process" class="process-section">[\s\S]*?<\/section>/,
   `<section id="process" class="process-section"><div class="wrap">${heading(...p.slice(0,4),'合作流程')}<div class="steps">${p[4].map(([a,b],i)=>`<article class="step"><span class="num">${String(i+1).padStart(2,'0')}</span><h3>${field(a,'合作流程')}</h3><p>${field(b,'合作流程')}</p></article>`).join('')}</div></div></section>`);
  const q=c.faq;
  html=html.replace(/<section class="contact" id="contact">/,`<section id="faq" class="faq-section"><div class="wrap"><div class="faq-heading"><div class="eyebrow">${field(q[0],'常见问题')}</div><h2>${field(q[1],'常见问题')}</h2><p>${field(q[2],'常见问题')}</p></div><div class="faq-list">${q[3].map(([a,b],i)=>`<details class="faq-item"><summary><span class="faq-number" aria-hidden="true">${String(i+1).padStart(2,'0')}</span><span>${field(a,'常见问题')}</span></summary><div class="faq-answer"><p>${field(b,'常见问题')}</p></div></details>`).join('')}</div></div></section><section class="contact" id="contact">`);
  // Only fields still present in the template should appear in the page editor.
  const used=new Set([...html.matchAll(/__BW_FIELD_(\d+)__/g)].map(x=>x[1]));
  schema.fields=schema.fields.filter(f=>used.has(f.id));
  for(const values of [schema.values,published,draft]) for(const id of Object.keys(values)) if(!used.has(id)) delete values[id];
  const esc=s=>String(s).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  fs.writeFileSync(schemaPath,JSON.stringify(schema,null,2)+'\n');fs.writeFileSync(templatePath,html);
  fs.writeFileSync(path.join(ROOT,files[locale]),html.replace(/__BW_FIELD_(\d+)__/g,(_,id)=>esc(published[id]||'')));
  db.prepare('INSERT INTO revisions(locale,content,created) VALUES(?,?,?)').run(locale,row.published,new Date().toISOString());
  db.prepare('UPDATE pages SET published=?,draft=?,version=version+1,updated=? WHERE locale=?').run(JSON.stringify(published),JSON.stringify(draft),new Date().toISOString(),locale);
  console.log(locale,schema.fields.length,'editable fields');
 }
 db.prepare('INSERT INTO settings(key,value) VALUES(?,?)').run('studioUpdate20261118',JSON.stringify({date:new Date().toISOString()}));
 db.exec('COMMIT');
} catch(e){db.exec('ROLLBACK');throw e;} finally {db.close();}
