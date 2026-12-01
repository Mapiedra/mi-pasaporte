# Mi Pasaporte 🌍

PWA de juegos con **las banderas de todos los países del mundo** y voz en español, pensada para un niño con
autismo: interfaz predecible, colores suaves, botones grandes, sin tiempo ni "perder". Es la hermana de
[Mi Garaje de Marcas](https://github.com/Mapiedra/mi-garage) y comparte su base.

**Web:** https://mapiedra.github.io/mi-pasaporte/

## Zonas y niveles
En la pantalla de inicio se elige **dónde viajamos** y **qué nivel**:

- **Zonas:** todo el mundo, Europa, América, Asia, África, Oceanía, *Hablan español* y *Unión Europea*.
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
3. **¿De dónde es?**: ¿de qué continente es la bandera? Si se ha elegido un continente, pregunta
   de qué parte (Balcanes, Caribe, Sudeste Asiático…).
4. **Puzle**: montar la bandera arrastrando las piezas (o tocando pieza y hueco).
5. **Parejas**: memoria con banderas.
6. **Escribe el país**: tocar las letras en orden.
7. **Mi pasaporte**: todas las banderas por continente, con los sellos ganados.

Ajustes para adultos: mantener pulsado el engranaje ⚙️ 2 segundos.

## Desarrollo
Sin compilación: HTML, CSS y JavaScript (módulos ES).

```bash
npm install                    # solo para regenerar datos/imágenes (sharp)
npm start                      # http://localhost:5174
npm run data                   # regenera js/countries.js y descarga banderas que falten
node scripts/make-icons.mjs    # iconos de la app
node scripts/make-social.mjs   # miniatura para compartir y favicon
```

- Niveles, grupos, nombres en español corregidos y banderas parecidas: `scripts/build-data.mjs`.
- Al publicar cambios, sube `VERSION` en `sw.js` para que los dispositivos instalados se actualicen.
- Cada `push` a `main` se publica solo en GitHub Pages (`.github/workflows/pages.yml`).

## Créditos
- Datos de países: [mledoze/countries](https://github.com/mledoze/countries) (licencia ODbL).
- Banderas: [flag-icons](https://github.com/lipis/flag-icons) (licencia MIT).
