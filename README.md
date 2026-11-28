# Every Noise 3D

Explora los 6,291 géneros de [Every Noise at Once](https://everynoise.com/) como una red neuronal 3D.
Pasa el mouse sobre un género: la cámara viaja hacia él y un reproductor 3D toca un preview de 30 s
(Deezer, con iTunes como respaldo).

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
