const test = require('node:test');
const assert = require('node:assert');
const I18n = require('../shared/js/i18n.js');

test('saved choice wins over browser language', () => {
  assert.strictEqual(I18n.pickLang('en', ['nl-NL']), 'en');
  assert.strictEqual(I18n.pickLang('nl', ['en-US']), 'nl');
});

test('Dutch browser language picks nl', () => {
  assert.strictEqual(I18n.pickLang(null, ['nl-BE', 'en']), 'nl');
  assert.strictEqual(I18n.pickLang(null, ['de-DE', 'nl']), 'nl');
});

test('other languages fall back to en', () => {
  assert.strictEqual(I18n.pickLang(null, ['en-US']), 'en');
  assert.strictEqual(I18n.pickLang('xx', []), 'en');
  assert.strictEqual(I18n.pickLang(null, undefined), 'en');
});

test('getLang survives a throwing localStorage', () => {
  global.localStorage = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  try {
    assert.ok(['nl', 'en'].includes(I18n.getLang()));
    assert.doesNotThrow(() => I18n.setLang('nl'));
  } finally {
    delete global.localStorage;
  }
});

test('format fills {placeholders} and leaves unknown ones', () => {
  assert.strictEqual(I18n.format('{name} wint met {n}', { name: 'Mees', n: 3 }), 'Mees wint met 3');
  assert.strictEqual(I18n.format('{a}{a} {b}', { a: 'x' }), 'xx {b}');
  assert.strictEqual(I18n.format('plain'), 'plain');
});

test('withCommon merges shared phrases, game keys win', () => {
  const d = I18n.withCommon({ nl: { title: 'Zeeslag', start: 'Varen!' }, en: { title: 'Battleships' } });
  assert.strictEqual(d.nl.title, 'Zeeslag');
  assert.strictEqual(d.nl.start, 'Varen!');
  assert.strictEqual(d.en.start, 'Start Game');
  assert.strictEqual(d.nl.playAgain, 'Opnieuw spelen');
  assert.strictEqual(I18n.format(d.nl.turn, { name: 'Anna' }), 'Anna is aan de beurt');
});

test('cleanName drops stored default names in either language', () => {
  assert.strictEqual(I18n.cleanName('Player 2'), '');
  assert.strictEqual(I18n.cleanName('Speler 10'), '');
  assert.strictEqual(I18n.cleanName('  Mees '), 'Mees');
  assert.strictEqual(I18n.cleanName(undefined), '');
  assert.strictEqual(I18n.playerName(0, 'nl'), 'Speler 1');
  assert.strictEqual(I18n.playerName(2, 'en'), 'Player 3');
});

test('t falls back to en, then key', () => {
  const dict = { nl: { a: 'NL-a' }, en: { a: 'EN-a', b: 'EN-b' } };
  assert.strictEqual(I18n.t(dict, 'b', 'nl'), 'EN-b');
  assert.strictEqual(I18n.t(dict, 'zz', 'nl'), 'zz');
  assert.strictEqual(I18n.t(dict, 'a', 'nl'), 'NL-a');
});
