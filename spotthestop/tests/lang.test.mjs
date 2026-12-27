import test from 'node:test';
import assert from 'node:assert';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
globalThis.localStorage = { getItem: () => 'nl', setItem() {} };
globalThis.MkI18n = require('../../shared/js/i18n.js');
const { nm, tx } = await import('../js/lang.js');

test('Dutch names for places, regions, groups and whole-network packs', () => {
  assert.strictEqual(nm('London'), 'Londen');
  assert.strictEqual(nm('Europe'), 'Europa');
  assert.strictEqual(nm('Train'), 'Trein');
  assert.strictEqual(nm('All tram stops'), 'Alle tramhaltes');
});

test('"Line X" becomes "Lijn X"; proper names and stations stay', () => {
  assert.strictEqual(nm('Line 7bis'), 'Lijn 7bis');
  assert.strictEqual(nm('Bakerloo'), 'Bakerloo');
  assert.strictEqual(nm('Harlesden'), 'Harlesden');
  assert.strictEqual(nm(undefined), undefined);
});

test('new places, countries and suburban-rail packs', () => {
  assert.strictEqual(nm('Copenhagen'), 'Kopenhagen');
  assert.strictEqual(nm('Germany'), 'Duitsland');
  assert.strictEqual(nm('Major hubs'), 'Grote knooppunten');
  assert.strictEqual(nm('All S-Bahn stations'), 'Alle S-Bahn-stations');
  assert.strictEqual(nm('All tram stops'), 'Alle tramhaltes');
  assert.strictEqual(nm('RER A'), 'RER A');
});

test('UI text fills placeholders', () => {
  assert.strictEqual(tx('packStops', { n: 3 }), '3 haltes');
  assert.strictEqual(tx('lockLines', { pct: 70, count: 3, group: 'metro' }), '70% op 3 metrolijnen');
});
