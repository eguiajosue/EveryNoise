# Every Noise 3D

Pilotea una nave por un universo de géneros musicales: cada galaxia es un género general, cada sistema
solar un subgénero y cada estrella un género por descubrir. Al entrar en órbita de una estrella, un disco 3D
toca un preview de 30 s (Deezer, con iTunes como respaldo).

**Controles:** el mouse dirige la nave (apunta hacia donde quieres ir) · W/S acelerar/frenar · A/D girar · ↑/↓ cabeceo · R/F subir/bajar ·
Shift turbo · E orbitar la estrella marcada · M mapa del universo · Espacio pausa la música. En celular: joystick y
botones en pantalla. El árbol de géneros y el buscador funcionan como piloto automático. `?q=low` fuerza la
calidad baja.

## Desarrollo

```bash
npm install
npm run dev      # servidor local
npm test         # pruebas
npm run build    # sitio estático en dist/
```

Datos: `data/everynoise.json` (6,291 géneros de Every Noise, ya procesados) + géneros extra de
MusicBrainz y Wikidata, hasta 10,000. Cada despliegue los descarga y arma `public/genres.json`:

```bash
python3 scripts/fetch_extra.py data/extra.json   # opcional, necesita internet
python3 scripts/extract.py                        # sectores, jerarquía y posiciones
```

Para regenerar la base desde el HTML de Every Noise: `python3 scripts/extract.py --html ruta/a/index.html`.

## Publicación

GitHub Actions compila y publica en GitHub Pages en cada push. Activa una vez
**Settings → Pages → Source: GitHub Actions**.

Datos de géneros: everynoise.com (Glenn McDonald). Previews: Deezer / iTunes.

## Pruebas

```bash
npm test                  # unitarias (node:test)
npm run build && npm run e2e   # navegador (Playwright): vuelo, órbita, favoritos, enlaces
```

`python3 scripts/fetch_tracks.py` busca en Deezer una canción de ejemplo para cada género extra (caché en
`data/tracks.json`, que CI conserva entre despliegues).
