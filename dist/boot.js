// A classic script that runs before the app and depends on nothing else, so it
// works even when the modules do not. Its few texts live here for the same reason.
(function () {
  'use strict';
  var VERSION = '0.3.0';
  var FEEDBACK_URL = 'https://github.com/Laght43/gc-planner/issues/new';

  function browserName() { return (window.navigator && window.navigator.userAgent) || '?'; }
  // Version, language and browser only: never the page address, the account or an error text that may quote it.
  function feedbackLink(lang) {
    if (!/^https:\/\/github\.com\/[^/]+\/[^/]+\/issues\/new$/.test(FEEDBACK_URL)) return FEEDBACK_URL;
    var intro = lang === 'uk' ? 'Що ви робили і що пішло не так?' : 'What did you do and what went wrong?';
    var labels = lang === 'uk' ? ['Версія', 'Мова', 'Браузер'] : ['Version', 'Language', 'Browser'];
    var body = [intro, '', '', '---', labels[0] + ': ' + VERSION, labels[1] + ': ' + lang, labels[2] + ': ' + browserName()].join('\n');
    return FEEDBACK_URL + '?body=' + encodeURIComponent(body);
  }

  window.gcBoot = { version: VERSION, feedbackLink: feedbackLink };
})();
