'use strict';
const fs=require('node:fs'),path=require('node:path');
const {DatabaseSync}=require('node:sqlite');
const ROOT=path.resolve(__dirname,'..');
const copy=require('../content/studio-update.json');
const revised=require('../content/editorial-refinement.json');
const files={en:'index.html','zh-CN':'index-zh.html',fr:'index-fr.html',es:'index-es.html',ar:'index-ar.html'};
const db=new DatabaseSync(path.join(ROOT,'data/buildwise.sqlite'));
if(db.prepare("SELECT value FROM settings WHERE key='editorialRefinement20261118'").get())throw Error('Refinement already applied');
const escaped=s=>String(s).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
db.exec('BEGIN IMMEDIATE');
try {
 for(const [locale,r]of Object.entries(revised)){
  const templatePath=path.join(ROOT,'cms',locale+'.html'),schemaPath=path.join(ROOT,'cms',locale+'.json');
  let html=fs.readFileSync(templatePath,'utf8');
  const schema=JSON.parse(fs.readFileSync(schemaPath,'utf8'));
  const row=db.prepare('SELECT * FROM pages WHERE locale=?').get(locale);
  const published=JSON.parse(row.published),draft=JSON.parse(row.draft);
  const set=(id,value)=>{if(draft[id]===published[id])draft[id]=value;published[id]=schema.values[id]=value;const f=schema.fields.find(f=>f.id===id);if(f?.type==='text')f.label=value.slice(0,70);};
  const idOf=fragment=>{const id=/__BW_FIELD_(\d+)__/.exec(fragment)?.[1];if(!id)throw Error(locale+' missing field: '+fragment);return id;};
  const setMatch=(pattern,value)=>{const m=html.match(pattern);if(!m)throw Error(locale+' missing '+pattern);set(idOf(m[1]),value);};
  const setSection=(pattern,fn)=>{const m=html.match(pattern);if(!m)throw Error(locale+' missing section');fn(m[0]);};
  const remove=pattern=>{if(!pattern.test(html))throw Error(locale+' missing removal');html=html.replace(pattern,'');};
  setMatch(/<p class="hero-detail">([\s\S]*?)<\/p>/,r.heroDetail);
  // Remove three standalone repetitions: the strip, value band and cooperation panel.
  remove(/<div class="strip">(?:<div>[\s\S]*?<\/div>){3}<\/div>/);
  remove(/<section class="why-section studio-value-section" id="why-us">[\s\S]*?<\/section>/);
  remove(/<section><div class="wrap materials">[\s\S]*?<\/section>/);
  html=html.replace('<section id="services">','<section id="services"><span id="why-us" class="section-alias" aria-hidden="true"></span>');
  setSection(/<section id="services">[\s\S]*?<\/section>/,s=>set(idOf(s.match(/<\/h2><\/div><p>([\s\S]*?)<\/p>/)[1]),r.servicesIntro));
  setSection(/<section class="dark" id="experience">[\s\S]*?<\/section>/,s=>{
   const intro=s.match(/<h2>[\s\S]*?<\/h2><p>([\s\S]*?)<\/p><p>([\s\S]*?)<\/p>/);
   set(idOf(intro[1]),r.experienceIntro);set(idOf(intro[2]),r.experienceDetail);
   set(idOf(s.match(/<p class="caption project-experience-note">([\s\S]*?)<\/p>/)[1]),r.experienceNote);
   const projectFields=[...s.matchAll(/<div class="project">(__BW_FIELD_\d+__)/g)].map(m=>idOf(m[1]));
   set(projectFields[0],r.airport);set(projectFields[2],r.station);
  });
  setSection(/<section id="process" class="process-section">[\s\S]*?<\/section>/,s=>{
   set(idOf(s.match(/<div class="eyebrow">([\s\S]*?)<\/div>/)[1]),r.processNumber);
   set(idOf(s.match(/<\/h2><\/div><p>([\s\S]*?)<\/p>/)[1]),r.processIntro);
  });
  setSection(/<section id="faq" class="faq-section">[\s\S]*?<\/section>/,s=>{
   set(idOf(s.match(/<div class="eyebrow">([\s\S]*?)<\/div>/)[1]),r.faqNumber);
   const answers=[...s.matchAll(/<div class="faq-answer"><p>([\s\S]*?)<\/p>/g)];
   if(answers.length!==r.faqAnswers.length)throw Error('Question count mismatch');
   answers.forEach((a,i)=>set(idOf(a[1]),r.faqAnswers[i]));
  });
  // Reuse the former value-navigation entry for FAQ rather than adding another link.
  const nav=html.match(/<nav class="links"[\s\S]*?<\/nav>/)[0];
  let faqLink='';
  const cleaned=nav.replace(/<a href="(__BW_FIELD_\d+__)"([^>]*)>([\s\S]*?)<\/a>/g,(all,href,attrs,label)=>{
   const hrefId=idOf(href);
   if(published[hrefId]==='#why-us'){set(hrefId,'#faq');set(idOf(label),r.faqLabel);faqLink=`<a href="${href}">${label}</a>`;return '';}
   if(published[hrefId]==='#example')set(idOf(label),r.exampleLabel);
   return all;
  }).replace(/<a href="(__BW_FIELD_\d+__)" class="nav-cta">/,`${faqLink}<a href="$1" class="nav-cta">`);
  html=html.replace(nav,cleaned);
  const used=new Set([...html.matchAll(/__BW_FIELD_(\d+)__/g)].map(m=>m[1]));
  schema.fields=schema.fields.filter(f=>used.has(f.id));
  for(const v of [schema.values,published,draft])for(const id of Object.keys(v))if(!used.has(id))delete v[id];
  fs.writeFileSync(templatePath,html);fs.writeFileSync(schemaPath,JSON.stringify(schema,null,2)+'\n');
  fs.writeFileSync(path.join(ROOT,files[locale]),html.replace(/__BW_FIELD_(\d+)__/g,(_,id)=>escaped(published[id]||'')));
  db.prepare('INSERT INTO revisions(locale,content,created) VALUES(?,?,?)').run(locale,row.published,new Date().toISOString());
  db.prepare('UPDATE pages SET published=?,draft=?,version=version+1,updated=? WHERE locale=?').run(JSON.stringify(published),JSON.stringify(draft),new Date().toISOString(),locale);
  // Keep the editable-page seed text aligned with the policy/contact content source.
  copy[locale].hero[2]=r.heroDetail;copy[locale].services[3]=r.servicesIntro;
  copy[locale].experience.splice(3,3,r.experienceIntro,r.experienceDetail,r.experienceNote);
  copy[locale].process[0]=r.processNumber;copy[locale].process[3]=r.processIntro;
  copy[locale].faq[0]=r.faqNumber;copy[locale].faq[3].forEach((q,i)=>q[1]=r.faqAnswers[i]);
  copy[locale].contactNote=r.contactNote;
  console.log(locale,schema.fields.length,'fields');
 }
 for(const slug of ['baiyun-airport','kunming-south-railway-station']){
  const row=db.prepare('SELECT id,content FROM projects WHERE slug=?').get(slug);if(!row)throw Error('Missing '+slug);
  const content=JSON.parse(row.content);
  for(const[locale,r]of Object.entries(revised)){if(content[locale])content[locale].title=slug==='baiyun-airport'?r.airport:r.station;}
  db.prepare('UPDATE projects SET content=?,version=version+1 WHERE id=?').run(JSON.stringify(content),row.id);
 }
 fs.writeFileSync(path.join(ROOT,'content/studio-update.json'),JSON.stringify(copy,null,2)+'\n');
 db.prepare('INSERT INTO settings(key,value) VALUES(?,?)').run('editorialRefinement20261118',JSON.stringify({date:new Date().toISOString()}));
 db.exec('COMMIT');
} catch(e){db.exec('ROLLBACK');throw e;}finally{db.close();}
