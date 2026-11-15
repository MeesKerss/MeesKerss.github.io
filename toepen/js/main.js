(function () {
  var T = window.ToepenLogic;
  var I = window.MkI18n;
  var KEY = 'mkers-toepen';
  var LIMIT = 15;               // every game goes to 15
  var COLORS = ['#d97706', '#2563eb', '#16a34a', '#7c3aed', '#dc2626', '#0891b2', '#db2777', '#475569'];

  var DICT = {
    nl: {
      players: 'Spelers', names: 'Namen', start: 'Start', newShort: 'Nieuw',
      again: 'Nieuw spel', others: 'Andere spelers', undoLast: 'Laatste punt terugdraaien', player: 'Speler',
      aanpakken: 'Aanpakken', out: 'Af',
      aanOne: '{names} staat op aanpakken — nog één punt en het is voorbij. Elke ronde begint nu op 2.',
      aanMany: '{names} staan op aanpakken — nog één punt en het is voorbij. Elke ronde begint nu op 2.',
      and: 'en', isOut: '{name} is af', wins: '{name} wint!', draw: 'Gelijkspel!',
      confirmNew: 'Dit spel stoppen en opnieuw beginnen?', pts: 'pt', plus: '{name} +1', minus: '{name} −1'
    },
    en: {
      players: 'Players', names: 'Names', start: 'Start', newShort: 'New',
      again: 'New game', others: 'Other players', undoLast: 'Undo last point', player: 'Player',
      aanpakken: 'Aanpakken', out: 'Out',
      aanOne: '{names} is on aanpakken — one more point and it’s over. Every round now starts at 2.',
      aanMany: '{names} are on aanpakken — one more point and it’s over. Every round now starts at 2.',
      and: 'and', isOut: '{name} is out', wins: '{name} wins!', draw: 'It’s a draw!',
      confirmNew: 'Stop this game and start over?', pts: 'pt', plus: '{name} +1', minus: '{name} −1'
    }
  };

  function tr(key, vars) {
    var s = I.t(DICT, key);
    Object.keys(vars || {}).forEach(function (k) { s = s.split('{' + k + '}').join(vars[k]); });
    return s;
  }

  function $(id) { return document.getElementById(id); }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  /* ── State ─────────────────────────────────────── */

  var game = null;              // ToepenLogic state
  var setupCount = 4;
  var setupNames = [];

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify({ game: game, names: setupNames })); }
    catch (e) { /* storage blocked: game just won't survive a reload */ }
  }

  function load() {
    var raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) { return; }
    var data;
    try { data = JSON.parse(raw); } catch (e) { return; }
    if (!data) return;
    if (Array.isArray(data.names)) setupNames = data.names.filter(function (n) { return typeof n === 'string'; }).slice(0, 8);
    if (setupNames.length >= 2) setupCount = setupNames.length;
    game = data.game ? T.loadState(JSON.stringify(data.game)) : null;
  }

  /* ── Setup screen ──────────────────────────────── */

  function renderSetup() {
    $('cnt-val').textContent = setupCount;
    $('cnt-minus').disabled = setupCount <= 2;
    $('cnt-plus').disabled = setupCount >= 8;
    var list = $('name-list');
    var existing = [].map.call(list.querySelectorAll('input'), function (i) { return i.value; });
    existing.forEach(function (v, i) { setupNames[i] = v; });
    list.innerHTML = '';
    for (var i = 0; i < setupCount; i++) {
      var row = el('div', 'nrow');
      var dot = el('span', 'ndot');
      dot.style.background = COLORS[i];
      var inp = el('input', 'ninp');
      inp.type = 'text';
      inp.maxLength = 16;
      inp.placeholder = tr('player') + ' ' + (i + 1);
      inp.value = setupNames[i] || '';
      row.appendChild(dot);
      row.appendChild(inp);
      list.appendChild(row);
    }
  }

  function startGame(names) {
    game = T.newGame(names, LIMIT);
    save();
    showGame();
  }

  function namesFromSetup() {
    var inputs = $('name-list').querySelectorAll('input');
    setupNames = [].map.call(inputs, function (inp) { return inp.value.trim(); });
    return setupNames.map(function (n, i) { return n || tr('player') + ' ' + (i + 1); });
  }

  function showSetup() {
    $('end').hidden = true;
    $('app').style.display = 'none';
    $('setup').style.display = '';
    renderSetup();
  }

  function showGame() {
    $('setup').style.display = 'none';
    $('app').style.display = 'flex';
    render();
  }

  /* ── Game screen ───────────────────────────────── */

  function joinNames(list) {
    if (list.length === 1) return list[0];
    return list.slice(0, -1).join(', ') + ' ' + tr('and') + ' ' + list[list.length - 1];
  }

  // Tally marks: groups of five, four upright strokes and a diagonal strike.
  var SVG_NS = 'http://www.w3.org/2000/svg';
  function tally(n) {
    var STEP = 5, GROUP = 4 * STEP + 8, H = 18;
    var svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', 'tally');
    svg.setAttribute('height', H);
    svg.setAttribute('width', Math.max(1, Math.ceil(n / 5)) * GROUP);
    svg.setAttribute('aria-hidden', 'true');
    function line(x1, y1, x2, y2) {
      var l = document.createElementNS(SVG_NS, 'line');
      l.setAttribute('x1', x1); l.setAttribute('y1', y1);
      l.setAttribute('x2', x2); l.setAttribute('y2', y2);
      svg.appendChild(l);
    }
    for (var i = 0; i < n; i++) {
      var g = Math.floor(i / 5), k = i % 5, x0 = g * GROUP + 2;
      if (k < 4) line(x0 + k * STEP, 2, x0 + k * STEP, H - 2);
      else line(x0 - 2, H - 4, x0 + 3 * STEP + 2, 4);
    }
    return svg;
  }

  function renderBoard() {
    var board = $('board');
    board.innerHTML = '';
    var aanIds = T.onAanpakken(game).map(function (p) { return p.id; });

    game.players.forEach(function (p) {
      var isOut = p.points >= game.limit;
      var isAan = aanIds.indexOf(p.id) !== -1;

      var row = el('div', 'prow');
      row.style.setProperty('--c', COLORS[p.id % COLORS.length]);
      if (isOut) row.classList.add('out');
      if (isAan) row.classList.add('aan');

      var main = el('div', 'p-main');
      var name = el('div', 'p-name');
      name.appendChild(el('span', 'nm', p.name));
      if (isAan) name.appendChild(el('span', 'badge', tr('aanpakken')));
      if (isOut) name.appendChild(el('span', 'badge out', tr('out')));
      main.appendChild(name);
      main.appendChild(tally(Math.min(p.points, game.limit)));
      row.appendChild(main);

      var pts = el('div', 'p-pts');
      pts.appendChild(document.createTextNode(p.points));
      pts.appendChild(el('small', '', '/' + game.limit));
      row.appendChild(pts);

      // −1 stays usable on an out player, to correct a mis-tap that knocked them out.
      var minus = el('button', 'minus-btn', '−1');
      minus.type = 'button';
      minus.disabled = p.points === 0;
      minus.setAttribute('aria-label', tr('minus', { name: p.name }));
      minus.addEventListener('click', function () { change(p.id, -1); });
      row.appendChild(minus);

      var plus = el('button', 'plus-btn', '+1');
      plus.type = 'button';
      plus.disabled = isOut;
      plus.setAttribute('aria-label', tr('plus', { name: p.name }));
      plus.addEventListener('click', function () { change(p.id, 1); });
      row.appendChild(plus);

      board.appendChild(row);
    });
  }

  function renderBanner() {
    var aan = T.onAanpakken(game).map(function (p) { return p.name; });
    var banner = $('aan-banner');
    banner.hidden = aan.length === 0;
    if (aan.length) banner.textContent = tr(aan.length === 1 ? 'aanOne' : 'aanMany', { names: joinNames(aan) });
  }

  function renderEnd() {
    var r = T.result(game);
    $('end').hidden = !r.over;
    if (!r.over) return;
    $('end-title').textContent = r.winner ? tr('wins', { name: r.winner.name }) : tr('draw');
    var list = $('end-list');
    list.innerHTML = '';
    game.players.slice().sort(function (a, b) { return a.points - b.points; }).forEach(function (p) {
      var row = el('div', r.winner && r.winner.id === p.id ? 'win' : '');
      row.appendChild(el('span', '', p.name));
      row.appendChild(el('span', '', p.points + ' ' + tr('pts')));
      list.appendChild(row);
    });
  }

  function render() {
    renderBanner();
    renderBoard();
    renderEnd();
  }

  var toastTimer = null;
  function toast(msg) {
    var t = $('toast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, 2200);
  }

  function change(id, delta) {
    var wasIn = T.active(game).some(function (p) { return p.id === id; });
    game = T.adjust(game, id, delta);
    save();
    render();
    var p = game.players.filter(function (x) { return x.id === id; })[0];
    if (wasIn && p.points >= game.limit && !T.result(game).over) toast(tr('isOut', { name: p.name }));
  }

  /* ── Wiring ────────────────────────────────────── */

  $('cnt-minus').addEventListener('click', function () { if (setupCount > 2) { setupCount--; renderSetup(); } });
  $('cnt-plus').addEventListener('click', function () { if (setupCount < 8) { setupCount++; renderSetup(); } });
  $('start-btn').addEventListener('click', function () { startGame(namesFromSetup()); });

  $('end-undo').addEventListener('click', function () {
    game = T.undo(game);
    save();
    render();
  });
  $('new-btn').addEventListener('click', function () {
    if (game.rounds.length && !window.confirm(tr('confirmNew'))) return;
    game = null;
    save();
    showSetup();
  });
  $('again-btn').addEventListener('click', function () {
    startGame(game.players.map(function (p) { return p.name; }));
  });
  $('others-btn').addEventListener('click', function () {
    game = null;
    save();
    showSetup();
  });

  /* ── Boot ──────────────────────────────────────── */

  I.apply(DICT);
  load();
  if (game) showGame(); else showSetup();
})();
