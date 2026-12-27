// Language for Spot the Stop, on top of the shared MkI18n helper (loaded as a classic script).
// tx(): UI text. nm(): Dutch name for places, regions, transport groups and pack names from
// the data files. Station names and proper line names stay as they are.
const I = globalThis.MkI18n;

const DICT = I.withCommon({
  nl: {
    title: 'Spot the Stop', loading: 'Laden…', loadError: 'Er ging iets mis bij het laden van de kaart.',
    map: 'Kaart', home: 'Terug naar mkers.nl', quit: 'Stoppen', find: 'Zoek', next: 'Volgende →',
    inARow: '{n} op rij', newBest: 'Nieuw record', firstTry: 'eerste poging', bestStreak: 'beste reeks',
    missed: 'gemist', missedTap: 'Gemist — tik om te zien', packs: 'Pakketten',
    sub: 'Elk station is een stip. Geen namen. Waar ligt het?', placeMeta: '{n} haltes · {p}%',
    lockLines: '{pct}% op {count} {group}lijnen', lockAreas: '{pct}% op {count} gebieden',
    lockAll: '{pct}% op {names}', lockSome: '{pct}% op {count} van {names}',
    packStops: '{n} haltes', packBest: ' · beste {b} · {p}%', globe: '← Wereldbol',
    prevPlace: 'Vorige plaats', nextPlace: 'Volgende plaats', lines: 'Lijnen ({n})',
    locked: 'Op slot — speel eerst de kleinere pakketten.', hard: 'Moeilijk', noLines: 'geen lijnen',
    cont: 'Verder {a}/{b}', restartShort: 'Opnieuw', play: 'Spelen', soundOn: 'Geluid aan', soundOff: 'Geluid uit',
    hardTag: ' · Moeilijk',
    hereItIs: 'Hier is het'
  },
  en: {
    title: 'Spot the Stop', loading: 'Loading…', loadError: 'Something went wrong loading the map.',
    map: 'Map', home: 'Back to mkers.nl', quit: 'Quit', find: 'Find', next: 'Next →',
    inARow: '{n} in a row', newBest: 'New best', firstTry: 'first try', bestStreak: 'best streak',
    missed: 'missed', missedTap: 'Missed — tap to see', packs: 'Packs',
    sub: 'Every station is a dot. No names. Where is it?', placeMeta: '{n} stops · {p}%',
    lockLines: '{pct}% on {count} {group} lines', lockAreas: '{pct}% on {count} areas',
    lockAll: '{pct}% on {names}', lockSome: '{pct}% on {count} of {names}',
    packStops: '{n} stops', packBest: ' · best {b} · {p}%', globe: '← Globe',
    prevPlace: 'Previous place', nextPlace: 'Next place', lines: 'Lines ({n})',
    locked: 'Locked — keep playing the smaller packs.', hard: 'Hard mode', noLines: 'no lines',
    cont: 'Continue {a}/{b}', restartShort: 'Restart', play: 'Play', soundOn: 'Turn sound on', soundOff: 'Turn sound off',
    hardTag: ' · Hard',
    hereItIs: 'Here it is'
  }
});

const NAMES_NL = {
  // regions
  'Netherlands': 'Nederland', 'Europe': 'Europa', 'North America': 'Noord-Amerika', 'Asia': 'Azië',
  // places
  'Berlin': 'Berlijn', 'Munich': 'München', 'Nuremberg': 'Neurenberg', 'Paris': 'Parijs', 'London': 'Londen',
  'Vienna': 'Wenen', 'Brussels': 'Brussel', 'Prague': 'Praag', 'Lisbon': 'Lissabon', 'Tokyo': 'Tokio',
  'Milan': 'Milaan', 'Copenhagen': 'Kopenhagen', 'Warsaw': 'Warschau', 'Athens': 'Athene',
  // countries (Europe place)
  'Germany': 'Duitsland', 'France': 'Frankrijk', 'Belgium': 'België', 'Spain': 'Spanje', 'Italy': 'Italië',
  'United Kingdom': 'Verenigd Koninkrijk', 'Switzerland': 'Zwitserland', 'Austria': 'Oostenrijk', 'Poland': 'Polen',
  'Czech Republic': 'Tsjechië', 'Czechia': 'Tsjechië', 'Denmark': 'Denemarken', 'Sweden': 'Zweden', 'Norway': 'Noorwegen',
  'Ireland': 'Ierland', 'Luxembourg': 'Luxemburg', 'Hungary': 'Hongarije', 'Slovakia': 'Slowakije', 'Slovenia': 'Slovenië',
  'Croatia': 'Kroatië', 'Romania': 'Roemenië', 'Bulgaria': 'Bulgarije', 'Greece': 'Griekenland', 'Serbia': 'Servië',
  'Bosnia and Herzegovina': 'Bosnië en Herzegovina', 'North Macedonia': 'Noord-Macedonië', 'Albania': 'Albanië',
  'Estonia': 'Estland', 'Latvia': 'Letland', 'Lithuania': 'Litouwen',
  // transport groups
  'Ferry': 'Veerpont', 'Train': 'Trein', 'Everything': 'Alles', 'Provinces': 'Provincies', 'All': 'Alles', 'Countries': 'Landen',
  'Major hubs': 'Grote knooppunten',
  // whole-network packs
  'All metro stations': 'Alle metrostations', 'All tram stops': 'Alle tramhaltes', 'All bus stops': 'Alle bushaltes',
  'All ferry stops': 'Alle veerhaltes', 'Train stations': 'Treinstations', 'Intercity stations': 'Intercitystations',
  'All stations': 'Alle stations'
};

export const lang = () => I.getLang();
export const tx = (k, v) => I.format(I.t(DICT, k), v);

export function nm(s) {
  if (s == null || I.getLang() !== 'nl') return s;
  if (NAMES_NL[s]) return NAMES_NL[s];
  const m = /^Line (.+)$/.exec(s);
  if (m) return 'Lijn ' + m[1];
  const all = /^All (.+) stations$/.exec(s); // "All S-Bahn stations"
  return all ? `Alle ${all[1]}-stations` : s;
}

// Fills the page's data-i18n attributes and turns [data-lang-toggle] into the NL | EN switch.
// Switching reloads: the switch only shows on the globe menu, and progress lives in storage.
export function initLang() { I.init(DICT, () => location.reload()); }
