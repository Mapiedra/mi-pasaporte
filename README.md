# Mi Pasaporte 🌍

PWA de juegos con **las banderas de todos los países del mundo** y voz en español, pensada para un niño con
autismo: interfaz predecible, colores suaves, botones grandes, sin tiempo ni "perder". Es la hermana de
[Mi Garaje de Marcas](https://github.com/Mapiedra/mi-garage) y comparte su base.

**Web:** https://mapiedra.github.io/mi-pasaporte/

## Zonas y niveles
En la pantalla de inicio se elige **dónde viajamos** y **qué nivel**:

- **Zonas:** todo el mundo, Europa, América, Asia, África, Oceanía, *Hablan español*, *Unión Europea* y
  **España** (las 17 comunidades autónomas más Ceuta y Melilla, con su mapa propio en el globo).
- **Niveles** (acumulativos):
  1. ⭐ **Fácil**: las 32 banderas más conocidas.
  2. ⭐⭐ **Medio**: 88 países.
  3. ⭐⭐⭐ **Difícil**: los 197 países.
  4. 🏆 **Experto**: también 32 territorios (Groenlandia, Puerto Rico, Hong Kong…) y, como opciones,
     banderas que se parecen de verdad (Chad/Rumanía, Indonesia/Mónaco, cruces nórdicas…).

Si una zona tiene pocas banderas en el nivel elegido, se completa con las siguientes más fáciles.

## Juegos
1. **¿Qué país es?**: se ve una bandera y se elige el país.
2. **Escucha y toca**: la voz dice un país y hay que tocar su bandera.
3. **¿Dónde está?**: se arrastra la bandera hasta su país en un **globo terráqueo** (o en el mapa plano),
   o se toca el país. Cada acierto deja una banderita clavada. Tras dos fallos, el globo enseña dónde está.
   En nivel fácil se resalta el continente.
4. **¿De dónde es?**: ¿de qué continente es la bandera? Si se ha elegido un continente, pregunta
   de qué parte (Balcanes, Caribe, Sudeste Asiático…).
5. **Puzle**: montar la bandera arrastrando las piezas (o tocando pieza y hueco).
6. **Parejas**: memoria con banderas.
7. **Escribe el país**: tocar las letras en orden.
8. **Mi pasaporte**: todas las banderas por continente, en lista o en el globo, con los sellos ganados.

Ajustes para adultos: mantener pulsado el engranaje ⚙️ 2 segundos.

## Desarrollo
Sin compilación: HTML, CSS y JavaScript (módulos ES).

```bash
npm install                    # solo para regenerar datos/imágenes (sharp)
npm start                      # http://localhost:5174
npm run data                   # regenera js/countries.js y descarga banderas que falten
node scripts/build-spain.mjs   # descarga las banderas de las comunidades (source/spain.json)
node scripts/build-map.mjs     # regenera data/world.json (contornos para el globo)
node scripts/make-icons.mjs    # iconos de la app
node scripts/make-social.mjs   # miniatura para compartir y favicon
```

- Niveles, grupos, nombres en español corregidos y banderas parecidas: `scripts/build-data.mjs`.
- Al publicar cambios, sube `VERSION` en `sw.js` para que los dispositivos instalados se actualicen.
- Cada `push` a `main` se publica solo en GitHub Pages (`.github/workflows/pages.yml`).

## Créditos
- Datos de países: [mledoze/countries](https://github.com/mledoze/countries) (licencia ODbL).
- Banderas: [flag-icons](https://github.com/lipis/flag-icons) (licencia MIT).
- Contornos del mapa: [Natural Earth](https://www.naturalearthdata.com/) 1:50m (dominio público), vía world-atlas.
- Comunidades autónomas: banderas de [Wikimedia Commons](https://commons.wikimedia.org/) y contornos de
  [es-atlas](https://github.com/martgnz/es-atlas) (datos © Instituto Geográfico Nacional, CC BY 4.0).

El globo y el mapa están hechos a mano con Canvas 2D (`js/globe.js`), sin librerías: proyección ortográfica
y equirrectangular, giro con el dedo, zoom con pellizco y detección del país tocado.
