# Oráculo 52

PWA sin servidor ni dependencias. Todo corre en el teléfono.

## Instalarla
1. Descomprimí esta carpeta y subila a un hosting con https: arrastrala en https://app.netlify.com/drop, o usá Vercel o GitHub Pages.
2. Abrí el enlace en el teléfono. En Android con Chrome: menú, "Instalar app". En iPhone con Safari: Compartir, "Agregar a inicio".
3. En Ajustes, esperá a que "Sin internet" diga que está lista. Desde ahí anda en modo avión.

El enlace es público para quien lo tenga. No guarda ni envía datos: mazos y ajustes quedan en el teléfono.

Para probarla en la PC: `npx serve .` y abrir http://localhost:3000

## Archivos
- `motor.js`: cálculo, órdenes, intérprete de voz y código de vibración. Sin pantalla ni red.
- `app.js`, `index.html`, `estilo.css`: la interfaz.
- `mesa3d.js`: la mesa 3D. Usa `lib/three.js` (Three.js 0.187 recortado) y lo hecho en Blender que está en `modelos/`. Si el teléfono no tiene WebGL, la app muestra las cartas planas.
- `cartas/`: las 52 cartas y el dorso, arte original.
- `sw.js`: uso sin internet. Al cambiar un archivo, subí `VERSION`.
- `audio/`: 52 archivos, `8P.mp3` = ocho de picas. Para usar tu voz, reemplazalos con el mismo nombre.
- `test/motor.test.js`: `node test/motor.test.js`

## Cambiar los gráficos
En la carpeta `fuente-grafica`, fuera de la app: `baraja.py` dibuja las cartas y `escena.py` genera en Blender el paño, los modelos y el ícono. `oraculo52.blend` se abre con Blender 5.3. No hace falta subirla al hosting.

## Créditos
Three.js (MIT). Audios generados con la voz Piper es_AR "daniela" (datos OpenSLR 61, licencia CC BY-SA 4.0). Tipografías Bodoni Moda y Figtree (OFL).
