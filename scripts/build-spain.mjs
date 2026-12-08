// Comunidades y ciudades autónomas de España: banderas y datos.
// - Banderas: Wikimedia Commons (SVG), convertidas a PNG 4:3 como las de los países.
// - Contornos: es-atlas (datos del Instituto Geográfico Nacional, CC BY 4.0), los añade build-map.mjs.
// Genera source/spain.json (lo leen build-data.mjs y build-map.mjs) y assets/flags/es-*.png.
// Uso: node scripts/build-spain.mjs   (después: node scripts/build-data.mjs --no-flags && node scripts/build-map.mjs)
import sharp from 'sharp';
import { writeFile, access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const UA = { 'User-Agent': 'MiPasaporteBuilder/1.0 (app educativa sin animo de lucro)' };

// code · INE · nombre · cómo suena · zona · archivo en Commons
export const SPAIN = [
  ['es-an', '01', 'Andalucía', 'Andalucía', 'Sur', 'Flag_of_Andalucía.svg'],
  ['es-ar', '02', 'Aragón', 'Aragón', 'Este', 'Flag_of_Aragon.svg'],
  ['es-as', '03', 'Asturias', 'Asturias', 'Norte', 'Flag_of_Asturias.svg'],
  ['es-ib', '04', 'Islas Baleares', 'Islas Baleares', 'Islas', 'Flag_of_the_Balearic_Islands.svg'],
  ['es-cn', '05', 'Canarias', 'Canarias', 'Islas', 'Flag_of_the_Canary_Islands.svg'],
  ['es-cb', '06', 'Cantabria', 'Cantabria', 'Norte', 'Flag_of_Cantabria.svg'],
  ['es-cl', '07', 'Castilla y León', 'Castilla y León', 'Centro', 'Flag_of_Castile_and_León.svg'],
  ['es-cm', '08', 'Castilla-La Mancha', 'Castilla La Mancha', 'Centro', 'Flag_of_Castile-La_Mancha.svg'],
  ['es-ct', '09', 'Cataluña', 'Cataluña', 'Este', 'Flag_of_Catalonia.svg'],
  ['es-vc', '10', 'Comunidad Valenciana', 'Comunidad Valenciana', 'Este', 'Flag_of_the_Valencian_Community_(2x3).svg'],
  ['es-ex', '11', 'Extremadura', 'Extremadura', 'Centro', 'Flag_of_Extremadura.svg'],
  ['es-ga', '12', 'Galicia', 'Galicia', 'Norte', 'Flag_of_Galicia.svg'],
  ['es-md', '13', 'Madrid', 'Comunidad de Madrid', 'Centro', 'Flag_of_the_Community_of_Madrid.svg'],
  ['es-mc', '14', 'Murcia', 'Región de Murcia', 'Este', 'Flag_of_the_Region_of_Murcia.svg'],
  ['es-nc', '15', 'Navarra', 'Navarra', 'Norte', 'Flag_of_Navarre.svg'],
  ['es-pv', '16', 'País Vasco', 'País Vasco', 'Norte', 'Flag_of_the_Basque_Country.svg'],
  ['es-ri', '17', 'La Rioja', 'La Rioja', 'Norte', 'Flag_of_La_Rioja.svg'],
  ['es-ce', '18', 'Ceuta', 'Ceuta', 'Sur', 'Flag_of_Ceuta.svg'],
  ['es-ml', '19', 'Melilla', 'Melilla', 'Sur', 'Flag_of_Melilla.svg'],
];
// Banderas que se parecen (nivel experto)
const SIMILAR = { 'es-ct': ['es-ar', 'es-ib', 'es-vc'], 'es-ar': ['es-ct', 'es-vc', 'es-ib'], 'es-ib': ['es-ct', 'es-ar', 'es-vc'], 'es-vc': ['es-ct', 'es-ar', 'es-ib'],
  'es-cl': ['es-cm', 'es-md', 'es-mc'], 'es-cm': ['es-cl', 'es-md'], 'es-md': ['es-mc', 'es-cm', 'es-cl'], 'es-mc': ['es-md', 'es-cl'],
  'es-ce': ['es-ml', 'es-an'], 'es-ml': ['es-ce', 'es-ri'], 'es-an': ['es-ex', 'es-ce'], 'es-ex': ['es-an', 'es-cn'] };

const items = [];
for (const [code, ine, name, say, zone, file] of SPAIN) {
  const out = fileURLToPath(new URL(`assets/flags/${code}.png`, root));
  try { await access(out); } catch {
    // Commons limita las descargas seguidas: pausa entre archivos y reintentos si responde 429.
    let res;
    for (let t = 0; t < 6; t++) {
      await new Promise((r) => setTimeout(r, 2500 + t * 4000));
      res = await fetch(`https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(file)}`, { headers: UA, redirect: 'follow' });
      if (res.status !== 429) break;
    }
    if (!res.ok) { console.error('FALTA', code, file, res.status); continue; }
    const svg = Buffer.from(await res.arrayBuffer());
    // 4:3 como el resto (las de España son 2:3: se ajustan, igual que hace flag-icons)
    await sharp(svg, { density: 200 }).resize(640, 480, { fit: 'fill' }).png({ compressionLevel: 9, palette: true, quality: 90 }).toFile(out);
    console.log('ok', code, (await sharp(out).metadata()).size);
  }
  items.push({ code, ine, name, say, zone, similar: SIMILAR[code] || [] });
}
await writeFile(new URL('source/spain.json', root), JSON.stringify(items, null, 1));
console.log('comunidades:', items.length);
