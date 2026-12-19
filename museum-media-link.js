/* Accept a canonical archive selection, without changing ordinary cinema navigation. */
(() => {
  'use strict';
  function openSelection() {
    const values = new URLSearchParams(location.search).getAll('media');
    if (!values.length) return;
    const match = values.length === 1 && /^(movie|tv)-([1-9]\d{0,15})$/.exec(values[0]);
    const id = match && Number(match[2]);
    if (!match || !Number.isSafeInteger(id) || id < 1) {
      if (typeof window.showToast === 'function') window.showToast('Ссылка на экспонат некорректна. Выбери фильм или сериал в каталоге.', true);
      return;
    }
    if (typeof window.openMedia === 'function') window.openMedia(id, match[1]);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', openSelection, { once: true });
  else openSelection();
})();
