import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildNetwork, cleanName, slugify, disambiguateNames, relationMode, adoptCoastal } from '../tools/osm.mjs';
import { pointInMultiPolygon } from '../js/geo.js';

const node = (id, name, lat, lon) => ({ type: 'node', id, lat, lon, tags: { name } });
const stopM = (ref, lat, lon, role = 'stop') => ({ type: 'node', ref, role, lat, lon });
const wayM = (ref, pts) => ({ type: 'way', ref, role: '', geometry: pts.map(([lon, lat]) => ({ lat, lon })) });

// Metro 52, both directions. Southbound uses stop nodes ~120m from the northbound ones.
const fixture = [
  node(1, 'Noord', 52.4011, 4.9310), node(2, 'Noorderpark', 52.3900, 4.9200), node(3, 'Centraal Station', 52.3780, 4.9000),
  node(11, 'Noord', 52.4000, 4.9310), node(12, 'Noorderpark', 52.3889, 4.9200), node(13, 'Centraal Station', 52.3769, 4.9000),
  { type: 'relation', id: 100, tags: { route: 'subway', ref: '52', colour: '#00ADEF' }, members: [
    stopM(1, 52.4011, 4.9310), stopM(2, 52.3900, 4.9200), stopM(3, 52.3780, 4.9000),
    wayM(50, [[4.9310, 52.4011], [4.9255, 52.39555], [4.9200, 52.3900], [4.9000, 52.3780]]) ] },
  { type: 'relation', id: 101, tags: { route: 'subway', ref: '52', colour: '#00ADEF' }, members: [
    stopM(13, 52.3769, 4.9000), stopM(12, 52.3889, 4.9200), stopM(11, 52.4000, 4.9310),
    wayM(51, [[4.9000, 52.3769], [4.9310, 52.4000]]) ] },
];
const opts = { modes: ['subway', 'tram', 'bus', 'ferry', 'train'], stripPrefixes: ['Amsterdam'], aliases: {}, mergeMeters: 300, tolerance: 0.00005 };

test('merges both directions into one line and one stop per name', () => {
  const { stops, lines } = buildNetwork(fixture, opts);
  assert.equal(lines.length, 1);
  assert.equal(lines[0].id, 'subway-52');
  assert.equal(lines[0].colour, '#00ADEF');
  assert.deepEqual(stops.map((s) => s.id).sort(), ['centraal-station', 'noord', 'noorderpark']);
  assert.equal(lines[0].edges.length, 2);
  assert.deepEqual(stops.find((s) => s.id === 'noord').modes, ['subway']);
  assert.equal(lines[0].coords.length, 2);
});

test('same name far apart stays separate', () => {
  const els = [
    node(1, 'Kerkstraat', 52.36, 4.88), node(2, 'Kerkstraat', 52.39, 4.88), node(3, 'Dam', 52.373, 4.893),
    { type: 'relation', id: 9, tags: { route: 'bus', ref: '1' }, members: [stopM(1, 52.36, 4.88), stopM(3, 52.373, 4.893)] },
    { type: 'relation', id: 10, tags: { route: 'bus', ref: '2' }, members: [stopM(2, 52.39, 4.88), stopM(3, 52.373, 4.893)] },
  ];
  const { stops } = buildNetwork(els, opts);
  assert.deepEqual(stops.map((s) => s.id).sort(), ['dam', 'kerkstraat', 'kerkstraat-2']);
});

test('ignores modes not requested and maps light_rail to tram', () => {
  const els = [node(1, 'A', 52.3, 4.9), node(2, 'B', 52.31, 4.9),
    { type: 'relation', id: 1, tags: { route: 'light_rail', ref: '25' }, members: [stopM(1, 52.3, 4.9), stopM(2, 52.31, 4.9)] },
    { type: 'relation', id: 2, tags: { route: 'train', ref: 'x' }, members: [stopM(1, 52.3, 4.9), stopM(2, 52.31, 4.9)] }];
  const { lines } = buildNetwork(els, { ...opts, modes: ['tram'] });
  assert.deepEqual(lines.map((l) => l.id), ['tram-25']);
});

test('uses platforms when a relation has no stop members', () => {
  const els = [node(1, 'A', 52.3, 4.9), node(2, 'B', 52.31, 4.9),
    { type: 'relation', id: 1, tags: { route: 'tram', ref: '5' }, members: [stopM(1, 52.3, 4.9, 'platform'), stopM(2, 52.31, 4.9, 'platform_exit_only')] }];
  const { stops, lines } = buildNetwork(els, opts);
  assert.equal(stops.length, 2);
  assert.deepEqual(lines[0].edges, [['a', 'b']]);
});

test('cleanName strips prefix and applies alias', () => {
  assert.equal(cleanName('Amsterdam, Dam', ['Amsterdam'], {}), 'Dam');
  assert.equal(cleanName('Amsterdam Amstel', ['Amsterdam'], {}), 'Amstel');
  assert.equal(cleanName('Amsterdamsestraatweg', ['Amsterdam'], {}), 'Amsterdamsestraatweg');
  assert.equal(cleanName('Amsterdam Centraal', [], { 'Amsterdam Centraal': 'Centraal Station' }), 'Centraal Station');
});

test('slugify removes accents and punctuation', () => {
  assert.equal(slugify("Kon. Wilhelminaplein / Café 't Hoekje"), 'kon-wilhelminaplein-cafe-t-hoekje');
});

import { relationPolygons } from '../tools/osm.mjs';
const w = (role, pts) => ({ type: 'way', role, geometry: pts.map(([lon, lat]) => ({ lon, lat })) });
test('relationPolygons stitches split outer ways and attaches holes', () => {
  const rel = { type: 'relation', members: [
    w('outer', [[0, 0], [10, 0], [10, 10]]),
    w('outer', [[0, 0], [0, 10], [10, 10]]), // reversed direction piece
    w('inner', [[4, 4], [6, 4], [6, 6], [4, 6], [4, 4]]),
    w('outer', [[20, 20], [21, 20], [21, 21], [20, 20]]),
  ] };
  const polys = relationPolygons(rel);
  assert.equal(polys.length, 2);
  const big = polys.find((p) => p[0].some(([x]) => x === 10));
  assert.equal(big.length, 2);
  assert.equal(big[0].length, 5);
  assert.deepEqual(big[0][0], big[0].at(-1));
});

test('cleanName stationWords strips "Station X" and glued "Xstation"', () => {
  const o = { stationWords: true };
  assert.equal(cleanName('Station Gein', [], {}, o), 'Gein');
  assert.equal(cleanName('Amstelstation', [], {}, o), 'Amstel');
  assert.equal(cleanName('Station Zuid WTC-zijde', [], { 'Zuid WTC-zijde': 'Zuid' }, o), 'Zuid');
  assert.equal(cleanName('Centraal Station', [], {}, o), 'Centraal Station');
  assert.equal(cleanName('Station', [], {}, o), 'Station');
  assert.equal(cleanName('Station Gein', [], {}), 'Station Gein');
});

import { chainLines } from '../tools/osm.mjs';
test('chainLines joins touching pieces in any direction', () => {
  const chains = chainLines([[[0, 0], [1, 0]], [[2, 0], [1, 0]], [[2, 0], [3, 0]], [[9, 9], [10, 10]]]);
  assert.equal(chains.length, 2);
  const long = chains.find((c) => c.length === 4);
  assert.ok(long);
  const xs = long.map((p) => p[0]);
  assert.ok(JSON.stringify(xs) === '[0,1,2,3]' || JSON.stringify(xs) === '[3,2,1,0]');
});
test('buildNetwork emits one chained polyline for contiguous ways', () => {
  const els = [node(1, 'A', 52.3, 4.9), node(2, 'B', 52.31, 4.9),
    { type: 'relation', id: 1, tags: { route: 'tram', ref: '5' }, members: [stopM(1, 52.3, 4.9), stopM(2, 52.31, 4.9),
      wayM(1, [[4.9, 52.3], [4.9, 52.305]]), wayM(2, [[4.9, 52.305], [4.9, 52.31]])] }];
  const { lines } = buildNetwork(els, opts);
  assert.equal(lines[0].coords.length, 1);
  assert.deepEqual(lines[0].coords[0], [[4.9, 52.3], [4.9, 52.31]]);
});

test('line without ref is keyed by the name before ":" so both directions merge', () => {
  const els = [node(1, 'A', 51.5, -0.1), node(2, 'B', 51.51, -0.1),
    { type: 'relation', id: 1, tags: { route: 'subway', name: 'Bakerloo line: Harrow → Elephant' }, members: [stopM(1, 51.5, -0.1), stopM(2, 51.51, -0.1)] },
    { type: 'relation', id: 2, tags: { route: 'subway', name: 'Bakerloo line: Elephant → Harrow' }, members: [stopM(2, 51.51, -0.1), stopM(1, 51.5, -0.1)] }];
  const { lines } = buildNetwork(els, opts);
  assert.deepEqual(lines.map((l) => [l.id, l.ref]), [['subway-bakerloo-line', 'Bakerloo line']]);
});

test('cleanName strips configured suffixes', () => {
  assert.equal(cleanName('Baker Street Underground Station', [], {}, { stripSuffixes: ['Underground Station'] }), 'Baker Street');
  assert.equal(cleanName('Baker Street', [], {}, { stripSuffixes: ['Underground Station'] }), 'Baker Street');
});

test('cleanName unifies dash and apostrophe variants', () => {
  assert.equal(cleanName('Reuilly — Diderot'), 'Reuilly - Diderot');
  assert.equal(cleanName('Reuilly – Diderot'), 'Reuilly - Diderot');
  assert.equal(cleanName('Regent’s Park'), "Regent's Park");
});

test('nameTags picks the first available name tag (e.g. name:en for Tokyo)', () => {
  const els = [
    { type: 'node', id: 1, lat: 35.68, lon: 139.76, tags: { name: '東京', 'name:en': 'Tokyo' } },
    { type: 'node', id: 2, lat: 35.69, lon: 139.70, tags: { name: '新宿' } },
    { type: 'relation', id: 1, tags: { route: 'subway', ref: 'M' }, members: [stopM(1, 35.68, 139.76), stopM(2, 35.69, 139.70)] }];
  const { stops } = buildNetwork(els, { ...opts, nameTags: ['name:en', 'name'] });
  assert.deepEqual(stops.map((s) => s.name).sort(), ['Tokyo', '新宿']);
});

test('disambiguateNames suffixes colliding names with the lines serving them', () => {
  const net = {
    stops: [{ id: 'a', name: '86th Street' }, { id: 'b', name: '86th Street' }, { id: 'c', name: 'Canal Street' }],
    lines: [{ ref: 'Q', stops: ['a'] }, { ref: '6', stops: ['b', 'c'] }, { ref: '4', stops: ['b'] }, { ref: '<6>', stops: ['b'] }],
  };
  disambiguateNames(net);
  assert.deepEqual(net.stops.map((s) => s.name), ['86th Street (Q)', '86th Street (4/6)', 'Canal Street']);
});

test('mode rules: S-Bahn light rail counts as train; a rule can give all its routes one line ref', () => {
  const rules = [{ tags: { network: '^Docklands' }, mode: 'subway', ref: 'DLR' }, { tags: { route: '^light_rail$' }, mode: 'train' }];
  assert.deepEqual(relationMode({ route: 'light_rail', ref: 'S1' }, rules), { mode: 'train', ref: undefined });
  assert.deepEqual(relationMode({ route: 'light_rail', network: 'Docklands Light Railway', ref: 'S-L' }, rules), { mode: 'subway', ref: 'DLR' });
  assert.deepEqual(relationMode({ route: 'tram' }, rules), { mode: 'tram' });
});

test('lineKeyTags keeps same-ref lines of different operators apart; latinNames swaps Greek names', () => {
  const els = [
    { type: 'node', id: 1, lat: 0, lon: 0, tags: { name: 'Αθήνα', 'name:en': 'Athens' } }, { type: 'node', id: 2, lat: 0, lon: 1, tags: { name: 'B' } },
    { type: 'node', id: 3, lat: 5, lon: 5, tags: { name: 'C' } }, { type: 'node', id: 4, lat: 5, lon: 6, tags: { name: 'D' } },
    { type: 'relation', id: 10, tags: { route: 'train', ref: 'IC 1', operator: 'OSE' }, members: [stopM(1, 0, 0), stopM(2, 0, 1)] },
    { type: 'relation', id: 11, tags: { route: 'train', ref: 'IC 1', operator: 'DSB;Other' }, members: [stopM(3, 5, 5), stopM(4, 5, 6)] },
  ];
  const net = buildNetwork(els, { modes: ['train'], latinNames: true, lineKeyTags: ['operator'] });
  assert.deepEqual(net.lines.map((l) => l.id).sort(), ['train-dsb-ic-1', 'train-ose-ic-1']);
  assert.ok(net.stops.some((x) => x.name === 'Athens'));
});

test('stripPattern drops platform numbers but keeps numbers in the name', () => {
  const opts = { stripPattern: ' \\d{2}$' };
  assert.equal(cleanName('Banacha 05', [], {}, opts), 'Banacha');
  assert.equal(cleanName('Dywizjonu 303 03', [], {}, opts), 'Dywizjonu 303');
  assert.equal(cleanName('Dywizjonu 303', [], {}, opts), 'Dywizjonu 303');
});

test('stationFixes names unnamed stops by location', () => {
  const m = (ref, lon) => ({ type: 'node', ref, role: 'stop', lon, lat: 50 });
  const els = [{ type: 'relation', id: 1, tags: { route: 'train', ref: 'X' }, members: [m(1, 6), m(2, 7), m(3, 8)] },
    { type: 'node', id: 1, tags: { name: 'A' } }, { type: 'node', id: 2, tags: { ref: '4' } }, { type: 'node', id: 3, tags: { ref: '5' } }];
  const net = buildNetwork(els, { modes: ['train'], stationFixes: [{ name: 'Big Hbf', lon: 7.001, lat: 50 }] });
  assert.deepEqual(net.stops.map((x) => x.name), ['A', 'Big Hbf']);
});

test('adoptCoastal gives harbour stops to the nearest country, not foreign or far ones', () => {
  const sq = (a, b, c, d) => [[[a, b], [c, b], [c, d], [a, d], [a, b]]];
  const areas = { Land: [sq(0, 0, 1, 1)], Far: [sq(3, 0, 4, 1)] };
  const st = (name, lon) => ({ name, lon, lat: 0.5 });
  const got = adoptCoastal([st('in', 0.5), st('harbour', 1.05), st('foreign', -0.05), st('sea', 2)], areas, [sq(-1, 0, 0, 1)], 12);
  assert.deepEqual(got, ['harbour (Land)']);
  assert.ok(pointInMultiPolygon([1.05, 0.5], areas.Land));
});
