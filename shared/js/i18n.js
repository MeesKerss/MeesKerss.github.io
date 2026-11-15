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

  // '{name} wint' + {name:'Mees'} -> 'Mees wint'. Unknown placeholders stay as they are.
  function format(str, vars) {
    return String(str).replace(/\{(\w+)\}/g, function (m, k) {
      return vars && vars[k] != null ? String(vars[k]) : m;
    });
  }

  // Fills [data-i18n] (text), [data-i18n-html] (markup from our own dictionaries only),
  // [data-i18n-ph] (placeholder), [data-i18n-aria] (aria-label) and the page title (key 'title').
  function apply(dict) {
    if (typeof document === 'undefined') return;
    var l = getLang();
    document.documentElement.lang = l;
    function each(attr, fn) {
      var els = document.querySelectorAll('[' + attr + ']');
      for (var i = 0; i < els.length; i++) fn(els[i], t(dict, els[i].getAttribute(attr), l));
    }
    each('data-i18n', function (e, s) { e.textContent = s; });
    each('data-i18n-html', function (e, s) { e.innerHTML = s; });
    each('data-i18n-ph', function (e, s) { e.placeholder = s; });
    each('data-i18n-aria', function (e, s) { e.setAttribute('aria-label', s); });
    each('data-i18n-title', function (e, s) { e.title = s; });
    var pph = document.querySelectorAll('[data-player-ph]');
    for (var p = 0; p < pph.length; p++) pph[p].placeholder = playerName(Number(pph[p].getAttribute('data-player-ph')), l);
    if ((dict[l] && dict[l].title) || (dict.en && dict.en.title)) document.title = t(dict, 'title', l);
    syncToggles();
    document.dispatchEvent(new CustomEvent('mk-lang', { detail: l }));
  }

  var TOGGLE_CSS =
    '.lang-toggle{display:inline-flex;background:#f0ede8;border-radius:50px;padding:3px;gap:0}' +
    '.lang-toggle button{font:inherit;font-size:.68rem;font-weight:700;letter-spacing:.06em;border:0;' +
    'background:transparent;color:#999;padding:.3rem .65rem;border-radius:50px;cursor:pointer;' +
    '-webkit-tap-highlight-color:transparent;line-height:1.2}' +
    '.lang-toggle button.on{background:#111;color:#fff}' +
    '.lang-corner{position:absolute;top:.6rem;right:.75rem;z-index:5}';

  function syncToggles() {
    var bs = document.querySelectorAll('.lang-toggle [data-lang]');
    for (var i = 0; i < bs.length; i++) bs[i].classList.toggle('on', bs[i].getAttribute('data-lang') === getLang());
  }

  // Turns every empty [data-lang-toggle] into an NL | EN switch. onChange runs after the page re-translates.
  function init(dict, onChange) {
    if (typeof document === 'undefined') return;
    if (!document.getElementById('mk-lang-css')) {
      var st = document.createElement('style');
      st.id = 'mk-lang-css';
      st.textContent = TOGGLE_CSS;
      document.head.appendChild(st);
    }
    var hosts = document.querySelectorAll('[data-lang-toggle]');
    for (var i = 0; i < hosts.length; i++) {
      var h = hosts[i];
      if (h.childElementCount) continue;
      h.classList.add('lang-toggle');
      h.setAttribute('role', 'group');
      h.setAttribute('aria-label', 'Taal / Language');
      ['nl', 'en'].forEach(function (l) {
        var b = document.createElement('button');
        b.type = 'button';
        b.setAttribute('data-lang', l);
        b.textContent = l.toUpperCase();
        b.addEventListener('click', function () {
          if (getLang() === l) return;
          setLang(l);
          apply(dict);
          if (onChange) onChange(l);
        });
        h.appendChild(b);
      });
    }
    apply(dict);
  }

  // Phrases most games share. A game's own dictionary overrides any of these.
  var COMMON = {
    nl: {
      players: 'Spelers', names: 'Namen', start: 'Start spel', player: 'Speler',
      turn: '{name} is aan de beurt', gameOver: 'Spel voorbij', playAgain: 'Opnieuw spelen',
      restart: 'Opnieuw beginnen', tie: 'Gelijkspel', wins: '{name} wint!', back: 'Terug',
      round: 'Ronde {n}', pts: 'pt', cancel: 'Annuleren', ok: 'OK', menu: 'Menu'
    },
    en: {
      players: 'Players', names: 'Names', start: 'Start Game', player: 'Player',
      turn: "{name}'s turn", gameOver: 'Game Over', playAgain: 'Play Again',
      restart: 'Restart Game', tie: 'Tie Game', wins: '{name} wins!', back: 'Back',
      round: 'Round {n}', pts: 'pts', cancel: 'Cancel', ok: 'OK', menu: 'Menu'
    }
  };

  function withCommon(dict) {
    var out = {};
    ['nl', 'en'].forEach(function (l) {
      out[l] = {};
      Object.keys(COMMON[l]).forEach(function (k) { out[l][k] = COMMON[l][k]; });
      Object.keys((dict && dict[l]) || {}).forEach(function (k) { out[l][k] = dict[l][k]; });
    });
    return out;
  }

  function playerName(i, lang) {
    return t(COMMON, 'player', lang) + ' ' + (i + 1);
  }

  // Older saves stored "Player 1" as a real name; treat those as empty so the
  // current language's placeholder shows instead.
  function cleanName(v) {
    var s = String(v == null ? '' : v).trim();
    return /^(Player|Speler) \d+$/.test(s) ? '' : s;
  }

  var api = { pickLang: pickLang, getLang: getLang, setLang: setLang, t: t, format: format, apply: apply, init: init,
    withCommon: withCommon, playerName: playerName, cleanName: cleanName };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.MkI18n = api;
})(typeof window !== 'undefined' ? window : globalThis);
