/* Shared NL/EN language helper.
   Order: saved choice (localStorage 'mkers-lang') → browser language (nl*) → en. */
(function (root) {
  var KEY = 'mkers-lang';
  var LANGS = ['nl', 'en'];

  function pickLang(saved, languages) {
    if (LANGS.indexOf(saved) !== -1) return saved;
    var list = languages || [];
    for (var i = 0; i < list.length; i++) {
      if (String(list[i]).toLowerCase().indexOf('nl') === 0) return 'nl';
    }
    return 'en';
  }

  function readSaved() {
    try { return typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null; }
    catch (e) { return null; }
  }

  function browserLangs() {
    if (typeof navigator === 'undefined') return [];
    return navigator.languages && navigator.languages.length
      ? navigator.languages
      : [navigator.language || ''];
  }

  var current = null;

  function getLang() {
    if (!current) current = pickLang(readSaved(), browserLangs());
    return current;
  }

  function setLang(l) {
    current = pickLang(l, []);
    try { localStorage.setItem(KEY, current); } catch (e) { /* storage blocked */ }
  }

  function t(dict, key, lang) {
    var l = lang || getLang();
    if (dict[l] && dict[l][key] != null) return dict[l][key];
    if (dict.en && dict.en[key] != null) return dict.en[key];
    return key;
  }

  function apply(dict) {
    if (typeof document === 'undefined') return;
    var l = getLang();
    document.documentElement.lang = l;
    var els = document.querySelectorAll('[data-i18n]');
    for (var i = 0; i < els.length; i++) els[i].textContent = t(dict, els[i].getAttribute('data-i18n'), l);
    var phs = document.querySelectorAll('[data-i18n-ph]');
    for (var j = 0; j < phs.length; j++) phs[j].placeholder = t(dict, phs[j].getAttribute('data-i18n-ph'), l);
    document.dispatchEvent(new CustomEvent('mk-lang', { detail: l }));
  }

  var api = { pickLang: pickLang, getLang: getLang, setLang: setLang, t: t, apply: apply };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.MkI18n = api;
})(typeof window !== 'undefined' ? window : globalThis);
