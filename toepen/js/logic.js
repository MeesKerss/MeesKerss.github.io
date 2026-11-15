/* Toepen score logic — pure functions, no DOM.
   Points count up; a player at `limit` or more is out.
   At limit - 1 a player is "op aanpakken": every round then starts at 2. */
(function (root) {
  function clone(s) { return JSON.parse(JSON.stringify(s)); }

  function newGame(names, limit) {
    return {
      limit: limit === 10 ? 10 : 15,
      players: names.map(function (n, i) { return { id: i, name: String(n), points: 0 }; }),
      rounds: []
    };
  }

  function active(s) {
    return s.players.filter(function (p) { return p.points < s.limit; });
  }

  function onAanpakken(s) {
    return active(s).filter(function (p) { return p.points === s.limit - 1; });
  }

  function startValue(s) {
    return onAanpakken(s).length ? 2 : 1;
  }

  function shift(s, changes, sign) {
    var n = clone(s);
    n.players.forEach(function (p) {
      var d = Number(changes[p.id]) || 0;
      p.points = Math.max(0, p.points + sign * d);
    });
    return n;
  }

  function applyRound(s, changes) {
    var clean = {};
    Object.keys(changes).forEach(function (k) {
      var v = Math.round(Number(changes[k]));
      if (v > 0) clean[k] = v;
    });
    var n = shift(s, clean, 1);
    n.rounds.push({ changes: clean });
    return n;
  }

  // One tap: +1 or -1 for one player. Recorded so undo can reverse it; a -1 at 0 is a no-op.
  function adjust(s, id, delta) {
    var p = s.players.filter(function (x) { return x.id === id; })[0];
    if (!p) return clone(s);
    var actual = Math.max(0, p.points + delta) - p.points;
    if (!actual) return clone(s);
    var n = clone(s);
    n.players.forEach(function (x) { if (x.id === id) x.points += actual; });
    var changes = {};
    changes[id] = actual;
    n.rounds.push({ changes: changes });
    return n;
  }

  function undo(s) {
    if (!s.rounds.length) return clone(s);
    var last = s.rounds[s.rounds.length - 1];
    var n = shift(s, last.changes, -1);
    n.rounds.pop();
    return n;
  }

  function result(s) {
    var a = active(s);
    if (a.length > 1) return { over: false, winner: null };
    if (a.length === 1) return { over: true, winner: a[0] };
    // Everyone is out: only players who were still in before the last round compete.
    var last = s.rounds.length ? s.rounds[s.rounds.length - 1].changes : {};
    var contenders = s.players.filter(function (p) { return p.points - (Number(last[p.id]) || 0) < s.limit; });
    if (!contenders.length) contenders = s.players;
    var min = Math.min.apply(null, contenders.map(function (p) { return p.points; }));
    var low = contenders.filter(function (p) { return p.points === min; });
    return { over: true, winner: low.length === 1 ? low[0] : null };
  }

  function loadState(json) {
    var s;
    try { s = JSON.parse(json); } catch (e) { return null; }
    if (!s || (s.limit !== 10 && s.limit !== 15)) return null;
    if (!Array.isArray(s.players) || s.players.length < 2 || !Array.isArray(s.rounds)) return null;
    var okPlayers = s.players.every(function (p) {
      return p && typeof p.id === 'number' && typeof p.name === 'string' &&
        typeof p.points === 'number' && isFinite(p.points);
    });
    var okRounds = s.rounds.every(function (r) { return r && typeof r.changes === 'object' && r.changes; });
    return okPlayers && okRounds ? s : null;
  }

  var api = { newGame: newGame, active: active, onAanpakken: onAanpakken, startValue: startValue,
    applyRound: applyRound, adjust: adjust, undo: undo, result: result, loadState: loadState };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ToepenLogic = api;
})(typeof window !== 'undefined' ? window : globalThis);
