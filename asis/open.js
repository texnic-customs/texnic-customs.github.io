'use strict';
// Accept only catalogue IDs. Never use a caller-provided destination.
function destinations(query) {
  const match = /^\?track=([1-9]\d{0,9})(?:&album=([1-9]\d{0,9}))?$/.exec(query);
  if (!match || match[0] !== query) return null;
  const [, track, album] = match;
  if (Number(track) > 9000000000 || (album && Number(album) > 900000000 && album !== '9000000000')) return null;
  const target = 'track/' + track + (album ? '?album=' + album : '');
  const fallback = 'https://music.yandex.ru/' + (album ? 'album/' + album + '/' : '') + 'track/' + track;
  return {
    fallback, direct: 'asis://' + target,
    intent: 'intent://' + target + '#Intent;scheme=asis;package=ru.texnic.music;S.browser_fallback_url=' +
      encodeURIComponent(fallback) + ';end'
  };
}

function openTrack() {
  const links = !location.hash && destinations(location.search);
  const el = id => document.getElementById(id);
  const status = el('status');
  if (!links) {
    status.textContent = 'Ссылка на трек неполная. Попросите отправить её ещё раз.';
    return;
  }
  el('heading').textContent = 'Слушать трек';
  const android = /Android/i.test(navigator.userAgent);
  const desktop = /Windows NT/i.test(navigator.userAgent);
  const app = el('app');
  app.href = android ? links.intent : links.direct;
  if (!android && !desktop) app.remove();
  el('yandex').href = links.fallback;
  el('actions').hidden = false;
  status.textContent = 'Сейчас откроется Яндекс Музыка.';
  const timer = setTimeout(() => {
    if (!document.hidden) location.replace(links.fallback);
  }, desktop ? 5500 : android ? 3200 : 800);
  function cancel() {
    clearTimeout(timer);
    status.textContent = 'Если приложение не открылось, выберите Яндекс Музыку.';
  }
  // An explicit choice must never be overridden after switching apps or coming back.
  for (const event of ['focusin', 'pointerdown', 'keydown', 'click']) {
    document.addEventListener(event, cancel, { once: true });
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) cancel(); });
  window.addEventListener('pagehide', cancel, { once: true });
}
openTrack();
