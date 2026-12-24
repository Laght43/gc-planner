// A classic script that runs before the app and depends on nothing else, so it
// works even when the modules do not. Its few texts live here for the same reason:
// i18n.js may be the very file that failed. It also keeps to syntax old browsers read.
(function () {
  'use strict';
  var VERSION = '0.4.0';
  var LABEL = VERSION + ' beta';
  var FEEDBACK_URL = 'https://github.com/Laght43/gc-planner/issues/new';

  function browserName() { return (window.navigator && window.navigator.userAgent) || '?'; }
  // Version, language and browser only: never the page address, the account or an error text that may quote it.
  function feedbackLink(lang) {
    if (!/^https:\/\/github\.com\/[^/]+\/[^/]+\/issues\/new$/.test(FEEDBACK_URL)) return FEEDBACK_URL;
    var intro = lang === 'uk' ? 'Що ви робили і що пішло не так?' : 'What did you do and what went wrong?';
    var labels = lang === 'uk' ? ['Версія', 'Мова', 'Браузер'] : ['Version', 'Language', 'Browser'];
    var body = [intro, '', '', '---', labels[0] + ': ' + LABEL, labels[1] + ': ' + lang, labels[2] + ': ' + browserName()].join('\n');
    return FEEDBACK_URL + '?body=' + encodeURIComponent(body);
  }

  var START_LIMIT_MS = 15000;
  var over = false, shown = false;

  function screenLang() {
    var saved = null;
    try { saved = window.localStorage.getItem('gc-planner:lang'); } catch (error) { /* storage is blocked */ }
    return saved || (window.navigator && window.navigator.language) || 'en';
  }
  // An ordinary reload may take the same bad file from the browser's HTTP cache, so
  // the site's files are first requested anew. The page reloads even if that fails.
  function reload() {
    var again = function () { window.location.reload(); };
    var files = window.performance && window.performance.getEntriesByType ? window.performance.getEntriesByType('resource') : [];
    var own = files.map(function (entry) { return entry.name; }).filter(function (url) { return url.indexOf(window.location.origin + '/') === 0; });
    if (!window.fetch || !own.length) { again(); return; }
    setTimeout(again, 5000);
    Promise.all(own.map(function (url) { return window.fetch(url, { cache: 'reload' }).catch(function () {}); })).then(again);
  }
  // Drawn inside #app: if the app does start after all, its first render replaces this screen.
  function fail() {
    var app = document.querySelector('#app');
    if (over || shown || !app) return;
    // The placeholder is gone, so an app is on screen: an older app.js from a cache does not report its start.
    if (!document.querySelector('#app > .loading')) { stop(); return; }
    shown = true;
    var link = feedbackLink(screenLang()).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
    app.innerHTML = '<div class="loading boot-failed" role="alert">' +
      '<div lang="uk"><strong>Планер не відкрився</strong><p>Якийсь файл сайту не завантажився. Оновіть сторінку. Якщо не допоможе, перевірте інтернет і спробуйте за кілька хвилин.</p><p>Ваші збережені дані не зачеплено.</p></div>' +
      '<div lang="en"><strong>The planner did not open</strong><p>A part of the site did not load. Reload the page. If that does not help, check your internet and try again in a few minutes.</p><p>Your saved data is not affected.</p></div>' +
      '<button type="button" class="button primary" id="boot-reload"><span lang="uk">Оновити сторінку</span> · <span lang="en">Reload the page</span></button>' +
      '<a href="' + link + '" target="_blank" rel="noopener noreferrer"><span lang="uk">Повідомити про помилку</span> · <span lang="en">Report a problem</span></a></div>';
    document.querySelector('#boot-reload').addEventListener('click', reload);
  }
  function onError(event) {
    var target = event.target;
    // A file that did not load reports itself on its element. Only scripts stop the app; a font or an icon does not.
    if (target && target !== window && target.tagName) { if (target.tagName === 'SCRIPT') fail(); return; }
    // Browser extensions run their own scripts in the page.
    if (event.filename && event.filename.indexOf(window.location.origin) !== 0) return;
    fail();
  }
  function stop() {
    over = true;
    clearTimeout(timer);
    window.removeEventListener('error', onError, true);
    window.removeEventListener('unhandledrejection', fail);
  }
  window.addEventListener('error', onError, true);
  window.addEventListener('unhandledrejection', fail);
  var timer = setTimeout(fail, START_LIMIT_MS);

  window.gcBoot = { version: LABEL, feedbackLink: feedbackLink, fail: fail, started: stop };
})();
