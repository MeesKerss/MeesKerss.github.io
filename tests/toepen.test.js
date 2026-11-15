const test = require('node:test');
const assert = require('node:assert');
const T = require('../toepen/js/logic.js');

const pts = s => s.players.map(p => p.points);
const id = (s, name) => s.players.find(p => p.name === name).id;

test('new game: everyone at 0, round starts at 1', () => {
  const s = T.newGame(['a', 'b', 'c'], 15);
  assert.deepStrictEqual(pts(s), [0, 0, 0]);
  assert.strictEqual(s.limit, 15);
  assert.strictEqual(T.startValue(s), 1);
  assert.strictEqual(T.active(s).length, 3);
});

test('aanpakken at limit - 1 makes the round start at 2', () => {
  let s = T.newGame(['a', 'b'], 15);
  s = T.applyRound(s, { [id(s, 'a')]: 14 });
  assert.deepStrictEqual(T.onAanpakken(s).map(p => p.name), ['a']);
  assert.strictEqual(T.startValue(s), 2);

  let t = T.newGame(['a', 'b'], 10);
  t = T.applyRound(t, { [id(t, 'b')]: 9 });
  assert.deepStrictEqual(T.onAanpakken(t).map(p => p.name), ['b']);
  assert.strictEqual(T.startValue(t), 2);
});

test('player on 14 who gets +1 is out', () => {
  let s = T.newGame(['a', 'b', 'c'], 15);
  s = T.applyRound(s, { [id(s, 'a')]: 14 });
  s = T.applyRound(s, { [id(s, 'a')]: 1 });
  assert.deepStrictEqual(T.active(s).map(p => p.name), ['b', 'c']);
  assert.strictEqual(T.onAanpakken(s).length, 0);
  assert.strictEqual(T.startValue(s), 1);
});

test('applyRound does not mutate the old state', () => {
  const s = T.newGame(['a', 'b'], 15);
  T.applyRound(s, { [id(s, 'a')]: 3 });
  assert.deepStrictEqual(pts(s), [0, 0]);
  assert.strictEqual(s.rounds.length, 0);
});

test('undo restores points and brings an out player back', () => {
  let s = T.newGame(['a', 'b', 'c'], 15);
  s = T.applyRound(s, { [id(s, 'a')]: 14 });
  s = T.applyRound(s, { [id(s, 'a')]: 2, [id(s, 'b')]: 1 });
  assert.strictEqual(T.active(s).length, 2);
  s = T.undo(s);
  assert.deepStrictEqual(pts(s), [14, 0, 0]);
  assert.strictEqual(T.active(s).length, 3);
  assert.strictEqual(s.rounds.length, 1);
  const empty = T.undo(T.newGame(['a', 'b'], 15));
  assert.strictEqual(empty.rounds.length, 0);
});

test('result: last player standing wins', () => {
  let s = T.newGame(['a', 'b', 'c'], 15);
  assert.deepStrictEqual(T.result(s), { over: false, winner: null });
  s = T.applyRound(s, { [id(s, 'a')]: 15, [id(s, 'b')]: 16 });
  const r = T.result(s);
  assert.strictEqual(r.over, true);
  assert.strictEqual(r.winner.name, 'c');
});

test('result: everyone out in the same round -> fewest points wins, tie is a draw', () => {
  let s = T.newGame(['a', 'b'], 15);
  s = T.applyRound(s, { [id(s, 'a')]: 15, [id(s, 'b')]: 17 });
  assert.deepStrictEqual({ over: T.result(s).over, w: T.result(s).winner.name }, { over: true, w: 'a' });

  let t = T.newGame(['a', 'b'], 15);
  t = T.applyRound(t, { [id(t, 'a')]: 16, [id(t, 'b')]: 16 });
  assert.deepStrictEqual(T.result(t), { over: true, winner: null });
});

test('result: earlier-out players never win the everyone-out tie-break', () => {
  const setup = () => {
    let s = T.newGame(['a', 'b', 'c'], 15);
    s = T.applyRound(s, { [id(s, 'a')]: 15 });
    return T.applyRound(s, { [id(s, 'b')]: 14, [id(s, 'c')]: 14 });
  };
  let s = T.applyRound(setup(), { 1: 3, 2: 2 }); // b 17, c 16; a sits on 15
  assert.strictEqual(T.result(s).winner.name, 'c');
  s = T.applyRound(setup(), { 1: 2, 2: 1 }); // b 16, c 15 ties a's 15
  assert.strictEqual(T.result(s).winner.name, 'c');
});

test('adjust: +1 and -1 per player, never below 0, undo reverses it', () => {
  let s = T.newGame(['a', 'b'], 15);
  s = T.adjust(s, id(s, 'a'), 1);
  s = T.adjust(s, id(s, 'a'), 1);
  assert.deepStrictEqual(pts(s), [2, 0]);
  s = T.adjust(s, id(s, 'a'), -1);
  assert.deepStrictEqual(pts(s), [1, 0]);
  const before = T.adjust(s, id(s, 'b'), -1);
  assert.deepStrictEqual(pts(before), [1, 0]);
  assert.strictEqual(before.rounds.length, s.rounds.length, 'a no-op -1 is not recorded');
  s = T.undo(s);
  assert.deepStrictEqual(pts(s), [2, 0]);
});

test('adjust: +1 on 14 knocks a player out and can end the game', () => {
  let s = T.newGame(['a', 'b'], 15);
  for (let i = 0; i < 14; i++) s = T.adjust(s, id(s, 'a'), 1);
  assert.strictEqual(T.onAanpakken(s)[0].name, 'a');
  s = T.adjust(s, id(s, 'a'), 1);
  assert.deepStrictEqual(T.result(s), { over: true, winner: s.players[1] });
  s = T.adjust(s, id(s, 'a'), -1);
  assert.strictEqual(T.result(s).over, false);
});

test('loadState validates input', () => {
  assert.strictEqual(T.loadState('garbage'), null);
  assert.strictEqual(T.loadState(null), null);
  assert.strictEqual(T.loadState('{"limit":15}'), null);
  assert.strictEqual(T.loadState('{"limit":15,"players":[{"id":1,"name":"a","points":"x"}],"rounds":[]}'), null);
  const s = T.applyRound(T.newGame(['a', 'b'], 15), { 0: 3 });
  assert.deepStrictEqual(T.loadState(JSON.stringify(s)), s);
});
