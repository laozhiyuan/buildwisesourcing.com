'use strict';
const fs = require('node:fs');
const path = require('node:path');
const escape = value => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const icons = {
 whatsapp: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.3"><path d="M7 25 3 29l1.5-7A13 13 0 1 1 7 25Z"/><path d="M11 9c-3 2 0 9 6 12 3 1 5-1 5-3l-4-2-2 2c-2-1-4-3-5-5l2-1-2-3Z" fill="currentColor" stroke="none"/></svg>',
 facebook: '<svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="16" fill="currentColor"/><path d="M18 30V18h4l1-5h-5v-2c0-2 1-3 4-3V4h-4c-5 0-6 3-6 7v2H9v5h3v12Z" fill="white"/></svg>',
 instagram: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.5"><rect x="3" y="3" width="26" height="26" rx="7"/><circle cx="16" cy="16" r="6"/><circle cx="24" cy="8" r="1.5" fill="currentColor" stroke="none"/></svg>',
 linkedin: '<svg viewBox="0 0 32 32"><rect width="32" height="32" rx="2" fill="currentColor"/><path d="M6 13h5v14H6zm8 0h5v2c2-4 9-3 9 3v9h-5v-8c0-3-4-3-4 0v8h-5Z" fill="white"/><circle cx="8.5" cy="7.5" r="2.5" fill="white"/></svg>'
};
module.exports = function contacts(html, locale, settings) {
 const data = settings || JSON.parse(fs.readFileSync(path.join(__dirname, 'contacts.json'), 'utf8'));
 const texts = {
 'zh-CN':['从您的图纸或性能目标开始。','告诉我们您计划建造什么、项目地点，以及希望材料达到的性能要求。','通过邮件发送图纸和需求，或选择您常用的社交平台与我们沟通。','与我们的团队联系','选择您喜欢的平台，讨论您的项目。'],
 en:['Start with your drawings<br>or performance targets.','Tell us what you are building, where it is located and what you need the materials to achieve.','Email your drawings and requirements, or connect with us on your preferred platform.','Connect with our team','Choose your preferred platform to discuss your project.'],
 fr:['Partez de vos plans ou de vos objectifs de performance.','Présentez votre projet, sa localisation et les performances attendues des matériaux.','Envoyez vos plans et besoins par e-mail ou contactez-nous sur votre plateforme préférée.','Contactez notre équipe','Choisissez votre plateforme pour discuter de votre projet.'],
 es:['Empiece con sus planos o sus objetivos de rendimiento.','Cuéntenos qué construye, dónde y qué prestaciones necesita de los materiales.','Envíe sus planos y requisitos por correo o contáctenos en su plataforma preferida.','Conecte con nuestro equipo','Elija su plataforma para hablar de su proyecto.'],
 ar:['ابدأ بمخططاتك أو أهداف الأداء.','أخبرنا عن مشروعك وموقعه والأداء المطلوب من المواد.','أرسل مخططاتك ومتطلباتك بالبريد الإلكتروني أو تواصل معنا عبر منصتك المفضلة.','تواصل مع فريقنا','اختر منصتك المفضلة لمناقشة مشروعك.']
 }[locale];
 const rows = [['whatsapp','WhatsApp',data.whatsappName ?? 'laozhiyuan',data.whatsapp],['whatsapp','WhatsApp',data.whatsappSecondaryName ?? 'Janechoi',data.whatsappSecondary],['facebook','Facebook',data.facebookName ?? 'laozhiyuan',data.facebook],['instagram','Instagram',data.instagramName ?? 'laozhiyuan',data.instagram],['linkedin','LinkedIn',data.linkedinName ?? 'laozhiyuan',data.linkedin]];
 const cards = (data.accounts || rows.map(([platform,label,name,value])=>({platform,name,value}))).map(({platform:key,name,value}) => {
  const label = {whatsapp:'WhatsApp',facebook:'Facebook',instagram:'Instagram',linkedin:'LinkedIn'}[key];
  const href = key === 'whatsapp' && value ? 'https://wa.me/' + value.replace(/\D/g,'') : /^https:\/\//i.test(value || '') ? value : '';
  const content = `<span class="social-icon ${key}" aria-hidden="true">${icons[key]}</span><span class="social-details"><strong>${label}</strong><span>${escape(name)}</span>${key === 'whatsapp' && value ? `<span dir="ltr">${escape(value)}</span>` : ''}</span>`;
  return href ? `<a class="social-card" href="${escape(href)}" target="_blank" rel="noopener noreferrer">${content}</a>` : `<div class="social-card">${content}</div>`;
 }).join('');
 // Keep the shared contact block aligned with the independently available technical services.
 const intro = require('./content/studio-update.json')[locale]?.contact;
 if (intro) { texts[0] = intro[0]; texts[1] = intro[1]; }
 const note = require('./content/studio-update.json')[locale]?.contactNote || texts[2];
 const email = escape(data.email);
 const section = `<section class="contact contact-social" id="contact"><div class="wrap contact-grid"><div class="contact-intro"><h2>${texts[0]}</h2><a class="contact-email" href="mailto:${email}"><span>${email}</span><span aria-hidden="true">↗</span></a><p class="contact-email-note">${escape(note)}</p></div><div class="contact-platforms"><h3>${texts[3]}</h3><div class="social-grid">${cards}</div></div></div></section>`;
 return html.replace(/<section class="contact" id="contact">[\s\S]*?<\/section>/,section);
};


module.exports.normalize = data => ({email:data.email||'',version:data.version||1,accounts:Array.isArray(data.accounts)?data.accounts:[['whatsapp','whatsapp','whatsappName','laozhiyuan'],['whatsapp','whatsappSecondary','whatsappSecondaryName','Janechoi'],['facebook','facebook','facebookName','laozhiyuan'],['instagram','instagram','instagramName','laozhiyuan'],['linkedin','linkedin','linkedinName','laozhiyuan']].map(([platform,key,name,fallback])=>({platform,name:data[name]??fallback,value:data[key]||''}))});
