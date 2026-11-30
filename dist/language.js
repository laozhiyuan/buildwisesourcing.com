/* Language preference stays in this browser; explicit language URLs take priority. */
(() => {
  const pages = { en: 'index.html', 'zh-CN': 'index-zh.html', ar: 'index-ar.html', fr: 'index-fr.html', es: 'index-es.html' };
  const key = 'buildwise.language';
  const supported = value => Object.hasOwn(pages, value);
  let saved;
  try { saved = localStorage.getItem(key); } catch {}
  const url = new URL(location.href);
  const project = url.pathname === '/projects' || url.pathname.startsWith('/projects/') || ['/privacy','/service-terms'].includes(url.pathname);
  if (url.pathname === '/' || (project && !url.searchParams.has('lang'))) {
    const preferred = String(navigator.languages?.[0] || navigator.language || 'en').toLowerCase().split('-')[0];
    const lang = supported(saved) ? saved : preferred === 'zh' ? 'zh-CN' : supported(preferred) ? preferred : 'en';
    if (project) url.searchParams.set('lang', lang);
    else url.pathname = '/' + pages[lang];
    location.replace(url.href);
  }
  document.addEventListener('click', event => {
    const link = event.target.closest?.('.language-picker a[lang], .languages a[lang]');
    const lang = link?.getAttribute('lang');
    if (supported(lang)) {
      try { localStorage.setItem(key, lang); } catch {}
    }
  });
})();
