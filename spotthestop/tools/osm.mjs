// Pure transform: Overpass elements (route relations from `out geom` + member node/way tags) -> { stops, lines }.
import { haversineKm, simplifyLine, roundCoord, pointInPolygon, pointInMultiPolygon } from '../js/geo.js';

const MODE_MAP = { subway: 'subway', tram: 'tram', light_rail: 'tram', bus: 'bus', ferry: 'ferry', train: 'train' };
const STOP_ROLE = /^stop(_entry_only|_exit_only)?$/;
const PLATFORM_ROLE = /^platform(_entry_only|_exit_only)?$/;

export function slugify(s) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

export function cleanName(raw, stripPrefixes = [], aliases = {}, { stationWords = false, stripSuffixes = [], stripPattern = '' } = {}) {
  let name = String(raw).trim().replace(/\s+/g, ' ')
    .replace(/\s*[–—]\s*/g, ' - ') // en/em dash -> " - "
    .replace(/[‘’]/g, "'");
  for (const p of stripPrefixes) {
    for (const sep of [', ', ' ']) {
      if (name.startsWith(p + sep) && name.length > p.length + sep.length) {
        name = name.slice(p.length + sep.length).trim();
        break;
      }
    }
  }
  for (const suf of stripSuffixes) {
    if (name.endsWith(' ' + suf) && name.length > suf.length + 1) { name = name.slice(0, -suf.length - 1).trim(); break; }
  }
  if (stripPattern) name = name.replace(new RegExp(stripPattern), '').trim() || name; // e.g. platform numbers: "Banacha 05"
  if (stationWords) {
    const m = name.match(/^Station (.+)$/) || name.match(/^([A-Z][a-z]{2,})station$/);
    if (m) name = m[1];
  }
  return aliases[name] ?? name;
}

function memberPoint(m) {
  if (m.type === 'node' && m.lat != null) return [m.lon, m.lat];
  if (m.geometry && m.geometry.length) {
    const pts = m.geometry.filter(Boolean);
    const lon = pts.reduce((s, p) => s + p.lon, 0) / pts.length;
    const lat = pts.reduce((s, p) => s + p.lat, 0) / pts.length;
    return [lon, lat];
  }
  return null;
}

// Mode (and optionally a shared line ref) of a route relation: the first matching config rule
// ({ tags: { key: regex }, mode, ref? }), else by its route tag.
export function relationMode(tags, modeRules = []) {
  const r = modeRules.find((x) => Object.entries(x.tags).every(([k, re]) => new RegExp(re).test(tags[k] || '')));
  return r ? { mode: r.mode, ref: r.ref } : { mode: MODE_MAP[tags.route] };
}

const NON_LATIN = /[Ͱ-ϿЀ-ӿ]/; // Greek, Cyrillic

export function buildNetwork(elements, opts) {
  const { modes, stripPrefixes = [], aliases = {}, mergeMeters = 300, tolerance = 0.00005, stationWords = false, stripSuffixes = [], stripPattern = '', nameTags = ['name'],
    modeRules = [], latinNames = false, lineKeyTags = [], stationFixes = [] } = opts;
  const tags = new Map();
  const nameOf = (m) => {
    const t = tags.get(`${m.type}/${m.ref}`);
    if (!t) return undefined;
    const n = nameTags.map((k) => t[k]).find(Boolean);
    if (latinNames && n && NON_LATIN.test(n)) return t['name:en'] || t['name:latin'] || t.int_name || n;
    return n;
  };
  for (const el of elements) if (el.type !== 'relation' && el.tags) tags.set(`${el.type}/${el.id}`, el.tags);

  const clusters = []; // { name, first:[lon,lat], sumLon, sumLat, n, modes:Set }
  const byName = new Map();
  const clusterFor = (name, pt, mode) => {
    const list = byName.get(name) || [];
    let c = list.find((k) => haversineKm(k.first, pt) * 1000 <= mergeMeters);
    if (!c) {
      c = { name, first: pt, sumLon: 0, sumLat: 0, n: 0, modes: new Set() };
      list.push(c);
      byName.set(name, list);
      clusters.push(c);
    }
    c.sumLon += pt[0]; c.sumLat += pt[1]; c.n++; c.modes.add(mode);
    return c;
  };

  const lineMap = new Map();
  for (const rel of elements) {
    if (rel.type !== 'relation' || !rel.tags) continue;
    const { mode, ref: ruleRef } = relationMode(rel.tags, modeRules);
    if (!mode || !modes.includes(mode)) continue;
    const members = rel.members || [];
    let stopMembers = members.filter((m) => STOP_ROLE.test(m.role || ''));
    if (!stopMembers.some((m) => nameOf(m))) {
      stopMembers = members.filter((m) => PLATFORM_ROLE.test(m.role || ''));
    }
    const seq = [];
    for (const m of stopMembers) {
      const pt = memberPoint(m);
      // Some big stations have unnamed stops in OSM; stationFixes names them by location.
      const raw = nameOf(m) || (pt && stationFixes.find((f) => haversineKm([f.lon, f.lat], pt) <= 0.6)?.name);
      if (!raw || !pt) continue;
      const c = clusterFor(cleanName(raw, stripPrefixes, aliases, { stationWords, stripSuffixes, stripPattern }), pt, mode);
      if (seq[seq.length - 1] !== c) seq.push(c);
    }
    // No ref: key by the route name without its direction part ("Bakerloo line: A → B" -> "Bakerloo line").
    const ref = ruleRef || rel.tags.ref || (rel.tags.name ? rel.tags.name.split(':')[0].trim() : String(rel.id));
    // lineKeyTags (e.g. operator) keeps same-ref lines of different operators apart.
    const key = lineKeyTags.map((k) => (rel.tags[k] || '').split(/[;,]/)[0].trim()).filter(Boolean).concat(ref).join(' ');
    const id = `${mode}-${slugify(key) || rel.id}`;
    if (!lineMap.has(id)) {
      lineMap.set(id, { id, ref, mode, colour: rel.tags.colour || '#111', name: rel.tags.name || ref, ways: new Map(), stops: new Set(), pairs: [] });
    }
    const line = lineMap.get(id);
    if (!line.colour || line.colour === '#111') line.colour = rel.tags.colour || line.colour;
    for (const m of members) {
      if (m.type === 'way' && m.geometry && !line.ways.has(m.ref)) {
        const pts = m.geometry.filter(Boolean).map((p) => [p.lon, p.lat]);
        if (pts.length >= 2) line.ways.set(m.ref, pts);
      }
    }
    seq.forEach((c, i) => {
      line.stops.add(c);
      if (i > 0) line.pairs.push([seq[i - 1], c]);
    });
  }

  // Assign ids in creation order.
  const used = new Map();
  for (const c of clusters) {
    const base = slugify(c.name) || 'stop';
    const n = (used.get(base) || 0) + 1;
    used.set(base, n);
    c.id = n === 1 ? base : `${base}-${n}`;
  }

  const stops = clusters.map((c) => ({
    id: c.id, name: c.name,
    lat: Math.round((c.sumLat / c.n) * 1e5) / 1e5,
    lon: Math.round((c.sumLon / c.n) * 1e5) / 1e5,
    modes: [...c.modes],
  }));

  const lines = [...lineMap.values()].map((l) => {
    const seen = new Set();
    const edges = [];
    for (const [a, b] of l.pairs) {
      if (a === b) continue;
      const [x, y] = [a.id, b.id].sort();
      const k = `${x}|${y}`;
      if (seen.has(k)) continue;
      seen.add(k);
      edges.push([a.id, b.id]);
    }
    return { id: l.id, ref: l.ref, mode: l.mode, colour: l.colour, name: l.name, coords: chainLines([...l.ways.values()]).map((c) => simplifyLine(c, tolerance).map((p) => roundCoord(p))), stops: [...l.stops].map((c) => c.id), edges };
  });

  return { stops, lines };
}

// Coarse country borders leave harbour cities "in the sea". Gives each such stop to the nearest area within maxKm
// by adding a tiny square around it to that area; stops inside `others` (neighbouring countries) are left alone.
export function adoptCoastal(stops, areas, others, maxKm) {
  const all = Object.values(areas).flat();
  const adopted = [];
  for (const s of stops) {
    const pt = [s.lon, s.lat];
    if (pointInMultiPolygon(pt, all) || pointInMultiPolygon(pt, others)) continue;
    const kx = 111.32 * Math.cos((s.lat * Math.PI) / 180);
    const ky = 110.57;
    let best = { d: maxKm, name: null };
    for (const [name, polys] of Object.entries(areas)) {
      for (const ring of polys.flat()) {
        for (let i = 1; i < ring.length; i++) {
          const ax = (ring[i - 1][0] - s.lon) * kx, ay = (ring[i - 1][1] - s.lat) * ky;
          const dx = (ring[i][0] - s.lon) * kx - ax, dy = (ring[i][1] - s.lat) * ky - ay;
          const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
          const d = Math.hypot(ax + t * dx, ay + t * dy);
          if (d <= best.d) best = { d, name };
        }
      }
    }
    if (best.name) adopted.push({ s, name: best.name });
  }
  const e = 1e-4;
  for (const { s, name } of adopted) {
    areas[name] = areas[name].concat([[[[s.lon - e, s.lat - e], [s.lon + e, s.lat - e], [s.lon + e, s.lat + e], [s.lon - e, s.lat + e], [s.lon - e, s.lat - e]]]]);
  }
  return adopted.map(({ s, name }) => `${s.name} (${name})`);
}

// Boundary relation (from `out geom`) -> MultiPolygon coordinates [[outer, ...holes], ...].
const same = (a, b) => a[0] === b[0] && a[1] === b[1];
function stitch(parts) {
  const rings = [];
  const pool = parts.map((p) => p.slice());
  while (pool.length) {
    let ring = pool.shift();
    let grew = true;
    while (!same(ring[0], ring.at(-1)) && grew) {
      grew = false;
      for (let i = 0; i < pool.length; i++) {
        const p = pool[i];
        const end = ring.at(-1);
        if (same(p[0], end)) ring = ring.concat(p.slice(1));
        else if (same(p.at(-1), end)) ring = ring.concat(p.slice(0, -1).reverse());
        else if (same(p.at(-1), ring[0])) ring = p.concat(ring.slice(1));
        else if (same(p[0], ring[0])) ring = p.slice().reverse().concat(ring.slice(1));
        else continue;
        pool.splice(i, 1);
        grew = true;
        break;
      }
    }
    if (ring.length >= 4 && same(ring[0], ring.at(-1))) rings.push(ring);
  }
  return rings;
}

export function relationPolygons(rel) {
  const get = (role) => (rel.members || [])
    .filter((m) => m.type === 'way' && m.role === role && m.geometry)
    .map((m) => m.geometry.filter(Boolean).map((p) => [p.lon, p.lat]))
    .filter((pts) => pts.length >= 2);
  const outers = stitch(get('outer'));
  const inners = stitch(get('inner'));
  const polys = outers.map((o) => [o]);
  for (const inner of inners) {
    const host = polys.find((p) => pointInPolygon(inner[0], [p[0]]));
    if (host) host.push(inner);
  }
  return polys;
}

// Join polyline pieces that share endpoints into longer chains (direction-agnostic).
export function chainLines(parts) {
  const key = (p) => `${p[0]},${p[1]}`;
  const used = new Uint8Array(parts.length);
  const index = new Map();
  parts.forEach((p, i) => {
    for (const k of [key(p[0]), key(p.at(-1))]) {
      if (!index.has(k)) index.set(k, []);
      index.get(k).push(i);
    }
  });
  const take = (pt) => {
    for (const i of index.get(key(pt)) || []) if (!used[i]) { used[i] = 1; return parts[i]; }
    return null;
  };
  const chains = [];
  for (let i = 0; i < parts.length; i++) {
    if (used[i]) continue;
    used[i] = 1;
    let chain = parts[i].slice();
    for (let p; (p = take(chain.at(-1))); ) chain = chain.concat(same(p[0], chain.at(-1)) ? p.slice(1) : p.slice(0, -1).reverse());
    for (let p; (p = take(chain[0])); ) chain = (same(p.at(-1), chain[0]) ? p.slice(0, -1) : p.slice(1).reverse()).concat(chain);
    chains.push(chain);
  }
  return chains;
}

// Stations sharing a name (NYC has seven "86th Street"s) get their lines appended, MTA-style: "86th Street (4/5/6)".
export function disambiguateNames(net) {
  const count = new Map();
  for (const s of net.stops) count.set(s.name, (count.get(s.name) || 0) + 1);
  const refs = new Map();
  for (const l of net.lines) {
    const r = String(l.ref).replace(/[<>]/g, '');
    for (const id of l.stops) (refs.get(id) || refs.set(id, new Set()).get(id)).add(r);
  }
  const order = (a, b) => a.localeCompare(b, 'en', { numeric: true });
  for (const s of net.stops) {
    if (count.get(s.name) > 1 && refs.get(s.id)?.size) s.name = `${s.name} (${[...refs.get(s.id)].sort(order).join('/')})`;
  }
  return net;
}
