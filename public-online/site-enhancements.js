/* Shared interaction enhancements. No analytics or external requests. */
(() => {
  const picker = document.querySelector('.language-picker');
  const menu = document.querySelector('.menu-toggle');
  const nav = document.getElementById('navigation');
  const closeMenu = () => {
    nav?.classList.remove('open');
    menu?.setAttribute('aria-expanded', 'false');
  };
  picker?.querySelectorAll('a').forEach(link => {
    const base = link.getAttribute('href').split('#')[0];
    const update = () => link.setAttribute('href', base + location.hash);
    update();
    window.addEventListener('hashchange', update);
    link.addEventListener('click', () => { picker.open = false; });
  });
  document.addEventListener('click', event => {
    if (picker && !picker.contains(event.target)) picker.open = false;
    if (nav && menu && !nav.contains(event.target) && !menu.contains(event.target)) closeMenu();
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    if (picker?.open) { picker.open = false; picker.querySelector('summary')?.focus(); }
    if (nav?.classList.contains('open')) { closeMenu(); menu?.focus(); }
  });
  menu?.addEventListener('click', () => { if (picker) picker.open = false; });
})();
