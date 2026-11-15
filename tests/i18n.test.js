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

test('t falls back to en, then key', () => {
  const dict = { nl: { a: 'NL-a' }, en: { a: 'EN-a', b: 'EN-b' } };
  assert.strictEqual(I18n.t(dict, 'b', 'nl'), 'EN-b');
  assert.strictEqual(I18n.t(dict, 'zz', 'nl'), 'zz');
  assert.strictEqual(I18n.t(dict, 'a', 'nl'), 'NL-a');
});
