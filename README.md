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

Los datos (`public/genres.json`) se generan desde el HTML del espejo de Every Noise:

```bash
python3 scripts/extract.py ruta/a/index.html public/genres.json
```

## Publicación

GitHub Actions compila y publica en GitHub Pages en cada push. Activa una vez
**Settings → Pages → Source: GitHub Actions**.

Datos de géneros: everynoise.com (Glenn McDonald). Previews: Deezer / iTunes.
