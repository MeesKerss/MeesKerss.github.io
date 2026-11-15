(function () {
  var T = window.ToepenLogic;
  var I = window.MkI18n;
  var KEY = 'mkers-toepen';
  var COLORS = ['#d97706', '#2563eb', '#16a34a', '#7c3aed', '#dc2626', '#0891b2', '#db2777', '#475569'];

  var DICT = {
    nl: {
      players: 'Spelers', names: 'Namen', limit: 'Af bij', start: 'Start', newShort: 'Nieuw',
      worth: 'Ronde is waard', undo: 'Ongedaan maken', save: 'Ronde opslaan', again: 'Nieuw spel',
      others: 'Andere spelers', undoLast: 'Laatste ronde terugdraaien', player: 'Speler',
      limitHint: 'Op {n} punten sta je op aanpakken: elke ronde begint dan op 2.',
      round: 'Ronde {n}', aanpakken: 'Aanpakken', out: 'Af', fold: 'Gepast', lost: 'Verloren',
      aanOne: '{names} staat op aanpakken — nog één punt en het is voorbij. Deze ronde begint op 2.',
      aanMany: '{names} staan op aanpakken — nog één punt en het is voorbij. Deze ronde begint op 2.',
      and: 'en', hintPick: 'Tik op wie de ronde verloor. Gepast? Tik op “Gepast”.',
      hintReady: 'Klaar? Sla de ronde op.', isOut: '{name} is af', wins: '{name} wint!', draw: 'Gelijkspel!',
      confirmNew: 'Dit spel stoppen en opnieuw beginnen?', pts: 'pt'
    },
    en: {
      players: 'Players', names: 'Names', limit: 'Out at', start: 'Start', newShort: 'New',
      worth: 'Round is worth', undo: 'Undo', save: 'Save round', again: 'New game',
      others: 'Other players', undoLast: 'Undo last round', player: 'Player',
      limitHint: 'At {n} points you are on aanpakken: every round then starts at 2.',
      round: 'Round {n}', aanpakken: 'Aanpakken', out: 'Out', fold: 'Folded', lost: 'Lost',
      aanOne: '{names} is on aanpakken — one more point and it’s over. This round starts at 2.',
      aanMany: '{names} are on aanpakken — one more point and it’s over. This round starts at 2.',
      and: 'and', hintPick: 'Tap who lost the round. Folded? Tap “Folded”.',
      hintReady: 'Done? Save the round.', isOut: '{name} is out', wins: '{name} wins!', draw: 'It’s a draw!',
      confirmNew: 'Stop this game and start over?', pts: 'pt'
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
  var cur = null;               // { value, loser: id|null, folded: {id: pts} }
  var setupCount = 4;
  var setupLimit = 15;
  var setupNames = [];

  function freshRound() {
    cur = { value: T.startValue(game), loser: null, folded: {} };
  }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify({ game: game, cur: cur, names: setupNames, limit: setupLimit })); }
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
    if (data.limit === 10 || data.limit === 15) setupLimit = data.limit;
    game = data.game ? T.loadState(JSON.stringify(data.game)) : null;
    if (!game) return;
    var c = data.cur;
    if (c && typeof c.value === 'number' && c.value >= 1 && c.folded && typeof c.folded === 'object') {
      cur = { value: Math.round(c.value), loser: typeof c.loser === 'number' ? c.loser : null, folded: c.folded };
    } else {
      freshRound();
    }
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
    document.querySelectorAll('[data-limit]').forEach(function (b) {
      b.classList.toggle('on', Number(b.getAttribute('data-limit')) === setupLimit);
    });
    $('limit-hint').textContent = tr('limitHint', { n: setupLimit - 1 });
  }

  function startGame(names) {
    game = T.newGame(names, setupLimit);
    freshRound();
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
    renderGame();
  }

  /* ── Game screen ───────────────────────────────── */

  function joinNames(list) {
    if (list.length === 1) return list[0];
    return list.slice(0, -1).join(', ') + ' ' + tr('and') + ' ' + list[list.length - 1];
  }

  function roundHasPoints() {
    return cur.loser !== null || Object.keys(cur.folded).length > 0;
  }

  function renderBoard() {
    var board = $('board');
    board.innerHTML = '';
    var aanIds = T.onAanpakken(game).map(function (p) { return p.id; });

    game.players.forEach(function (p) {
      var isOut = p.points >= game.limit;
      var isAan = aanIds.indexOf(p.id) !== -1;
      var isLoser = cur.loser === p.id;
      var foldPts = cur.folded[p.id];

      var row = el('div', 'prow');
      row.style.setProperty('--c', COLORS[p.id % COLORS.length]);
      if (isOut) row.classList.add('out');
      if (isAan) row.classList.add('aan');
      if (isLoser) row.classList.add('loser');
      if (!isOut) {
        row.setAttribute('role', 'button');
        row.tabIndex = 0;
        row.addEventListener('click', function (e) {
          if (e.target.closest('button')) return;
          cur.loser = cur.loser === p.id ? null : p.id;
          if (cur.loser === p.id) delete cur.folded[p.id];
          changed();
        });
      }

      var main = el('div', 'p-main');
      var name = el('div', 'p-name');
      name.appendChild(el('span', 'nm', p.name));
      if (isAan) name.appendChild(el('span', 'badge', tr('aanpakken')));
      if (isOut) name.appendChild(el('span', 'badge out', tr('out')));
      main.appendChild(name);
      var bar = el('div', 'bar');
      var fill = el('i');
      fill.style.width = Math.min(100, (p.points / game.limit) * 100) + '%';
      bar.appendChild(fill);
      main.appendChild(bar);
      row.appendChild(main);

      var side = el('div', 'p-side');
      if (!isOut) {
        if (isLoser) {
          side.appendChild(el('span', 'mark', tr('lost') + ' +' + cur.value));
        } else if (foldPts != null) {
          var ctl = el('div', 'fold-ctl');
          var minus = el('button', '', '−');
          minus.type = 'button';
          minus.addEventListener('click', function () {
            if (cur.folded[p.id] <= 1) delete cur.folded[p.id];
            else cur.folded[p.id] -= 1;
            changed();
          });
          var plus = el('button', '', '+');
          plus.type = 'button';
          plus.addEventListener('click', function () { cur.folded[p.id] += 1; changed(); });
          ctl.appendChild(el('span', '', tr('fold')));
          ctl.appendChild(minus);
          ctl.appendChild(el('b', '', '+' + foldPts));
          ctl.appendChild(plus);
          side.appendChild(ctl);
        } else {
          var fb = el('button', 'fold-btn', tr('fold'));
          fb.type = 'button';
          fb.addEventListener('click', function () {
            cur.folded[p.id] = Math.max(1, cur.value - 1);
            changed();
          });
          side.appendChild(fb);
        }
      }
      row.appendChild(side);

      var pts = el('div', 'p-pts');
      pts.appendChild(document.createTextNode(p.points));
      pts.appendChild(el('small', '', '/' + game.limit));
      row.appendChild(pts);

      board.appendChild(row);
    });
  }

  function renderRound() {
    var aan = T.onAanpakken(game).map(function (p) { return p.name; });
    var banner = $('aan-banner');
    banner.hidden = aan.length === 0;
    if (aan.length) banner.textContent = tr(aan.length === 1 ? 'aanOne' : 'aanMany', { names: joinNames(aan) });
    $('val-num').textContent = cur.value;
    $('val-minus').disabled = cur.value <= T.startValue(game);
    $('save-btn').disabled = !roundHasPoints();
    $('undo-btn').disabled = game.rounds.length === 0;
    $('round-hint').textContent = roundHasPoints() ? tr('hintReady') : tr('hintPick');
    $('round-no').textContent = tr('round', { n: game.rounds.length + 1 });
  }

  function renderGame() {
    renderBoard();
    renderRound();
    renderOver();
  }

  function renderOver() {
    var r = T.result(game);
    var box = $('end');
    box.hidden = !r.over;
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

  function changed() {
    save();
    renderGame();
  }

  var toastTimer = null;
  function toast(msg) {
    var t = $('toast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, 2200);
  }

  function saveRound() {
    if (!roundHasPoints()) return;
    var before = T.active(game).map(function (p) { return p.id; });
    var changes = {};
    Object.keys(cur.folded).forEach(function (id) { changes[id] = cur.folded[id]; });
    if (cur.loser !== null) changes[cur.loser] = cur.value;
    game = T.applyRound(game, changes);
    var nowOut = game.players.filter(function (p) { return before.indexOf(p.id) !== -1 && p.points >= game.limit; });
    freshRound();
    changed();
    if (nowOut.length && !T.result(game).over) toast(tr('isOut', { name: joinNames(nowOut.map(function (p) { return p.name; })) }));
  }

  function undoRound() {
    if (!game.rounds.length) return;
    game = T.undo(game);
    freshRound();
    changed();
  }

  /* ── Wiring ────────────────────────────────────── */

  $('cnt-minus').addEventListener('click', function () { if (setupCount > 2) { setupCount--; renderSetup(); } });
  $('cnt-plus').addEventListener('click', function () { if (setupCount < 8) { setupCount++; renderSetup(); } });
  document.querySelectorAll('[data-limit]').forEach(function (b) {
    b.addEventListener('click', function () { setupLimit = Number(b.getAttribute('data-limit')); renderSetup(); });
  });
  $('start-btn').addEventListener('click', function () { startGame(namesFromSetup()); });

  $('toep-btn').addEventListener('click', function () { cur.value += 1; changed(); });
  $('val-minus').addEventListener('click', function () {
    if (cur.value > T.startValue(game)) { cur.value -= 1; changed(); }
  });
  $('save-btn').addEventListener('click', saveRound);
  $('undo-btn').addEventListener('click', undoRound);
  $('end-undo').addEventListener('click', undoRound);
  $('new-btn').addEventListener('click', function () {
    if (game.rounds.length && !window.confirm(tr('confirmNew'))) return;
    game = null;
    try { localStorage.removeItem(KEY); } catch (e) {}
    save();
    showSetup();
  });
  $('again-btn').addEventListener('click', function () {
    setupLimit = game.limit;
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
