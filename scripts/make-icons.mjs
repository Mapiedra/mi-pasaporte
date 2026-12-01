// Genera todos los iconos PNG de la app a partir de assets/icons/icon.svg.
// El manifest solo usa PNG: algunos Android eligen el SVG y la app sale sin icono.
// Uso: node scripts/make-icons.mjs
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';

const BG = '#1f6f78'; // color de fondo del icono
const p = (name) => fileURLToPath(new URL(`../assets/icons/${name}`, import.meta.url));
const svg = (size) => sharp(p('icon.svg'), { density: 400 }).resize(size, size).png().toBuffer();
const solid = (size) => sharp({ create: { width: size, height: size, channels: 4, background: BG } });

// Iconos normales (esquinas redondeadas transparentes): todos los tamaños habituales.
for (const s of [48, 72, 96, 128, 144, 152, 192, 256, 384, 512]) {
  await sharp(await svg(s)).png({ compressionLevel: 9 }).toFile(p(`icon-${s}.png`));
}
// Maskable (Android recorta en círculo/gota): fondo hasta el borde y dibujo en el 80 % central.
for (const s of [192, 512]) {
  const inner = await svg(Math.round(s * 0.8));
  await solid(s).composite([{ input: inner, gravity: 'center' }]).png({ compressionLevel: 9 }).toFile(p(`maskable-${s}.png`));
}
// iPhone / iPad: cuadrados opacos (iOS redondea las esquinas por su cuenta).
for (const [s, name] of [[180, 'apple-touch-icon.png'], [167, 'apple-touch-icon-167.png'], [152, 'apple-touch-icon-152.png']]) {
  const inner = await svg(s);
  await solid(s).composite([{ input: inner }]).flatten({ background: BG }).png({ compressionLevel: 9 }).toFile(p(name));
}
console.log('iconos listos');
