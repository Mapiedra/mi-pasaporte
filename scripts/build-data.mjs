// Genera js/countries.js y descarga las banderas a assets/flags/.
// Fuentes: source/countries-source.json (github.com/mledoze/countries, licencia ODbL)
//          y las banderas SVG de flag-icons (github.com/lipis/flag-icons, licencia MIT).
// Uso: node scripts/build-data.mjs [--no-flags]
import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const root = new URL('../', import.meta.url);
const src = JSON.parse(await readFile(new URL('source/countries-source.json', root), 'utf8'));
const FLAGS = 'https://cdn.jsdelivr.net/npm/flag-icons@7.2.3/flags/4x3/';

// ---------- Nombres en español (correcciones a la fuente) ----------
const NAME = {
  AX: 'Islas Åland', IR: 'Irán', BH: 'Baréin', BN: 'Brunéi', BW: 'Botsuana', DJ: 'Yibuti', GD: 'Granada',
  KG: 'Kirguistán', LS: 'Lesoto', ML: 'Malí', RO: 'Rumanía', SL: 'Sierra Leona', CD: 'República Democrática del Congo',
  CG: 'República del Congo', FO: 'Islas Feroe', CC: 'Islas Cocos', SH: 'Santa Elena', TK: 'Tokelau',
  VA: 'Vaticano', BQ: 'Caribe Neerlandés', MF: 'San Martín', SX: 'Sint Maarten', GS: 'Georgias del Sur',
  IO: 'Territorio Británico del Índico', TF: 'Tierras Australes Francesas', NF: 'Isla Norfolk', MM: 'Birmania',
  KN: 'San Cristóbal y Nieves', VG: 'Islas Vírgenes Británicas', VI: 'Islas Vírgenes de EE. UU.',
  MP: 'Islas Marianas del Norte', TC: 'Islas Turcas y Caicos', CZ: 'Chequia', TL: 'Timor Oriental',
};
// Cómo debe sonar (si difiere de lo escrito)
const SAY = { VI: 'Islas Vírgenes de Estados Unidos', SX: 'Sin Marten', CW: 'Curasao', KY: 'Islas Caimán' };

// Se juegan como países aunque la fuente los marque como no independientes.
const AS_COUNTRY = new Set(['XK', 'PS', 'TW']);
// Fuera: usan la bandera de otro país o no tienen bandera propia útil.
const SKIP = new Set(['BV', 'HM', 'UM', 'SJ', 'MF', 'BL', 'GP', 'MQ', 'GF', 'RE', 'YT', 'PM', 'WF', 'AQ', 'TF', 'CX', 'CC', 'NF', 'BQ']);

// ---------- Niveles ----------
// 1 = muy conocidas · 2 = conocidas · 3 = el resto de países · 4 = territorios (experto)
const L1 = 'ES FR IT DE PT GB IE US CA MX BR AR CL CO PE JP CN KR IN AU NZ RU GR CH SE NO NL BE TR EG MA ZA';
const L2 = 'AT DK FI PL CZ HU HR UA RO BG IS LU MC AD VA UY PY BO VE EC CU DO CR PA GT HN SV NI JM IL SA AE QA TH VN PH ID SG PK IR NG KE GH SN CM DZ TN ET SK SI RS EE LV LT CY MT';
const level1 = new Set(L1.split(' ')), level2 = new Set(L2.split(' '));

// ---------- Grupos ----------
const SPANISH = new Set('ES MX CO AR PE VE CL EC GT CU BO DO HN PY SV NI CR PA UY GQ PR'.split(' '));
const EU = new Set('AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE'.split(' '));

// ---------- Banderas que se parecen (para el nivel experto) ----------
const SIMILAR = [
  'TD RO AD MD', 'ID MC PL SG', 'IE CI IT', 'NL LU PY HR', 'RU SI SK RS', 'AU NZ TV CK', 'SN ML GN CM',
  'VE EC CO', 'NO IS DK FI SE FO AX', 'HN NI SV GT AR', 'CU PR', 'BE DE', 'AT LV', 'QA BH',
  'JO PS SD AE KW EH', 'YE EG SY IQ', 'TR TN', 'CN VN', 'AR UY', 'BO GH LT ET', 'NE IN', 'HU IT BG',
  'GB AU NZ FJ', 'US LR MY', 'CZ PH', 'MR PK', 'KP KR', 'GQ GA', 'LY SD', 'CL TX'.replace(' TX', ' CU'),
  'BF MZ', 'SA PK', 'MV TR', 'SM VA', 'TT KN', 'DM GD', 'NG NF', 'BS TT', 'CG ZM',
];
const similar = {};
for (const g of SIMILAR) {
  const codes = g.split(' ');
  for (const c of codes) similar[c] = [...new Set([...(similar[c] || []), ...codes.filter((x) => x !== c)])];
}

// ---------- Continentes y subregiones ----------
const SUB = {
  'Eastern Africa': 'África Oriental', 'Middle Africa': 'África Central', 'Northern Africa': 'Norte de África',
  'Southern Africa': 'África Austral', 'Western Africa': 'África Occidental', Caribbean: 'Caribe',
  'Central America': 'América Central', 'North America': 'América del Norte', 'South America': 'América del Sur',
  'Central Asia': 'Asia Central', 'Eastern Asia': 'Asia Oriental', 'South-Eastern Asia': 'Sudeste Asiático',
  'Southern Asia': 'Asia del Sur', 'Western Asia': 'Oriente Próximo', 'Central Europe': 'Europa Central',
  'Eastern Europe': 'Europa del Este', 'Northern Europe': 'Europa del Norte', 'Southeast Europe': 'Balcanes',
  'Southern Europe': 'Europa del Sur', 'Western Europe': 'Europa Occidental',
  'Australia and New Zealand': 'Australia y Nueva Zelanda', Melanesia: 'Melanesia', Micronesia: 'Micronesia', Polynesia: 'Polinesia',
};
const CONT = { Europe: 'europa', Asia: 'asia', Africa: 'africa', Americas: 'america', Oceania: 'oceania' };

const items = [];
for (const c of src) {
  const code = c.cca2;
  if (SKIP.has(code) || !CONT[c.region]) continue;
  const name = NAME[code] || c.translations.spa?.common || c.name.common;
  const isCountry = c.independent || AS_COUNTRY.has(code);
  const level = !isCountry ? 4 : level1.has(code) ? 1 : level2.has(code) ? 2 : 3;
  const groups = [];
  if (SPANISH.has(code)) groups.push('es');
  if (EU.has(code)) groups.push('eu');
  items.push({
    code: code.toLowerCase(), name, say: SAY[code] || name,
    cont: CONT[c.region], sub: SUB[c.subregion] || c.subregion, level,
    terr: !isCountry, groups, similar: (similar[code] || []).map((x) => x.toLowerCase()),
  });
}
items.sort((a, b) => a.name.localeCompare(b.name, 'es'));

// ---------- Banderas ----------
const flagsDir = new URL('assets/flags/', root);
await mkdir(flagsDir, { recursive: true });
const hashes = new Map();
const dropped = [];
if (!process.argv.includes('--no-flags')) {
  for (const it of items) {
    const file = new URL(`${it.code}.svg`, flagsDir);
    let svg;
    try { await access(file); svg = await readFile(file, 'utf8'); } catch {
      const res = await fetch(`${FLAGS}${it.code}.svg`);
      if (!res.ok) { console.error('FALTA bandera', it.code); it.missing = true; continue; }
      svg = await res.text();
      await writeFile(file, svg);
    }
    const h = createHash('sha1').update(svg.replace(/id="[^"]*"/g, '')).digest('hex');
    if (hashes.has(h)) { dropped.push(`${it.code}=${hashes.get(h)}`); it.dup = true; } else hashes.set(h, it.code);
  }
}
const final = items.filter((x) => !x.missing && !(x.dup && x.terr));
// Quitamos parecidos que no existan
const codes = new Set(final.map((x) => x.code));
for (const it of final) it.similar = it.similar.filter((c) => codes.has(c));

// Comunidades y ciudades autónomas de España (scripts/build-spain.mjs). Solo salen en la zona «España».
try {
  const spain = JSON.parse(await readFile(new URL('source/spain.json', root), 'utf8'));
  for (const s of spain) {
    final.push({ code: s.code, ext: 'png', name: s.name, say: s.say, cont: 'europa', sub: s.zone, level: 1,
      terr: false, ccaa: true, groups: ['esp'], similar: s.similar });
  }
} catch { /* sin comunidades */ }

const out = `// Generado por scripts/build-data.mjs — no editar a mano.
// Datos: mledoze/countries (ODbL). Banderas: flag-icons (MIT).
export const COUNTRIES = ${JSON.stringify(final.map(({ dup, missing, ...x }) => x), null, 0).replace(/},{/g, '},\n  {')};
`;
await writeFile(new URL('js/countries.js', root), out);
const by = (k) => final.reduce((m, x) => ((m[x[k]] = (m[x[k]] || 0) + 1), m), {});
console.log('total', final.length, 'por nivel', by('level'), 'por continente', by('cont'));
if (dropped.length) console.log('banderas repetidas:', dropped.join(' '));
