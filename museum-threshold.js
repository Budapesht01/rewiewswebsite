/* THE ARCHIVE / Thresholds. Local visual preference only. No account data or network requests. */
(() => {
  'use strict';
  const page = document.body;
  const mode = page?.dataset.museumThreshold;
  if (!['culture', 'personal', 'collector', 'research', 'ark'].includes(mode)) return;
  if (getComputedStyle(page).getPropertyValue('--museum-threshold-style').trim() !== '1') return;
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const marker = 'ta.threshold.v1.' + mode;
  let cueTimer = null;
  let cutTimer = null;
  let curtain = null;
  let destination = null;

  function clearCue() {
    window.clearTimeout(cueTimer);
    page.classList.remove('museum-threshold-entering');
  }
  function clearCut() {
    window.clearTimeout(cutTimer);
    curtain?.remove();
    curtain = null;
    destination = null;
  }
  function go() {
    const target = destination;
    clearCut();
    if (target) window.location.assign(target.href);
  }

  if (!window.location.hash && !motion.matches && !document.hidden) {
    try {
      if (!sessionStorage.getItem(marker)) {
        sessionStorage.setItem(marker, '1');
        page.classList.add('museum-threshold-entering');
        cueTimer = window.setTimeout(clearCue, 700);
      }
    } catch (_) {
      // No storage: preserve the plain, immediately readable entrance.
    }
  }

  document.addEventListener('click', event => {
    if (motion.matches || document.hidden || event.defaultPrevented || event.button !== 0 ||
        event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (!(event.target instanceof Element)) return;
    const link = event.target.closest('a[data-threshold-link][href]');
    if (!link || link.hasAttribute('download') ||
        (link.target && link.target !== '_self') || link.relList.contains('external')) return;
    const url = new URL(link.href, window.location.href);
    if (!['http:', 'https:'].includes(url.protocol) || url.origin !== window.location.origin ||
        url.hash || url.pathname === window.location.pathname) return;

    event.preventDefault();
    if (destination) return;
    destination = url;
    curtain = document.createElement('span');
    curtain.className = 'museum-threshold-cut';
    curtain.setAttribute('aria-hidden', 'true');
    page.append(curtain);
    cutTimer = window.setTimeout(go, 180);
  });

  motion.addEventListener?.('change', () => {
    if (!motion.matches) return;
    clearCue();
    if (destination) go();
  });
  window.addEventListener('pagehide', () => { clearCue(); clearCut(); });
})();
