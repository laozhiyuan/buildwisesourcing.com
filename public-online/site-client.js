(() => {
 document.getElementById('year').textContent = new Date().getFullYear();
 const menu = document.querySelector('.menu-toggle'), nav = document.getElementById('navigation');
 menu?.addEventListener('click', () => {
  const open = menu.getAttribute('aria-expanded') !== 'true';
  menu.setAttribute('aria-expanded', String(open)); nav?.classList.toggle('open', open);
 });
 nav?.querySelectorAll('a').forEach(a => a.addEventListener('click', () => { nav.classList.remove('open'); menu?.setAttribute('aria-expanded','false'); }));
 const form = document.getElementById('inquiry-form');
 if (!form) return;
 let pending = false;
 form.addEventListener('submit', async event => {
  event.preventDefault(); if(pending) return;
  const button = form.querySelector('button[type=submit]'), status = document.getElementById('form-status');
  const original = button.textContent;
  if(location.protocol==='file:') { status.textContent = form.dataset.offline; return; }
  pending=true;button.disabled=true;button.textContent=form.dataset.sending;status.textContent='';
  try {
   const data=Object.fromEntries(new FormData(form));data.locale=document.documentElement.lang;
   const response=await fetch('/api/inquiries',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
   if(!response.ok) throw new Error('submit');
   status.textContent=form.dataset.success;status.classList.add('submitted');form.reset();
  } catch { status.textContent=form.dataset.failure;status.classList.remove('submitted'); }
  finally { pending=false;button.disabled=false;button.textContent=original; }
 });
})();
