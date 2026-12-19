(() => {
  'use strict';
  try { if (localStorage.getItem('rated_token')) document.querySelectorAll('.signed-archive').forEach(a => { a.hidden = false; }); } catch (_) {}
  const enter = document.getElementById('enter-museum');
  const film = document.getElementById('entry-film');
  if (!enter || !film || typeof film.showModal !== 'function') return;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  let timeout = null, seen = false;
  try { seen = sessionStorage.getItem('ta.entered') === '1'; } catch (_) {}
  function finish() {
    clearTimeout(timeout);
    if (!film.open) return;
    film.close();
    location.hash = 'wings';
    const target = document.getElementById('wings');
    target.focus({preventScroll:true}); target.scrollIntoView();
  }
  enter.addEventListener('click', event => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || seen || reduce.matches) return;
    try { film.showModal(); } catch (_) { return; }
    event.preventDefault();
    seen = true;
    try { sessionStorage.setItem('ta.entered','1'); } catch (_) {}
    timeout = window.setTimeout(finish, 1450);
  });
  document.getElementById('skip-film').addEventListener('click', finish);
  film.addEventListener('cancel', event => {event.preventDefault(); finish();});
  window.addEventListener('pagehide', () => {clearTimeout(timeout); if(film.open) film.close();});
})();
