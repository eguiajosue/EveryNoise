# Every Noise 3D: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Red neuronal 3D con los 6,291 géneros de Every Noise, con hover magnético → zoom → reproductor 3D con preview de Deezer/iTunes, publicada en GitHub Pages.

**Architecture:** Vite + JS vanilla + Three.js. Datos estáticos en `public/genres.json`, generados una vez desde el HTML original. Toda la escena es un canvas; la UI 2D (inicio, buscador, panel) es DOM encima.

**Tech Stack:** three@0.187.0, vite@8.3.8, node:test para pruebas.

**Spec:** `docs/superpowers/specs/2026-11-28-everynoise-3d-design.md`

## Global Constraints
- `vite.config.js` → `base: '/everynoise/'` (nombre del repo en Pages, en minúsculas como la URL). Si el repo es `EveryNoise`, la ruta de Pages es `/EveryNoise/`: usar `base: './'` para que funcione en cualquier ruta.
- Sin backend, sin login. Previews de 30 s.
- Rendimiento: nodos en 1 `InstancedMesh`, aristas en 1 `LineSegments`.
- UI en español.

## Review Focus
1. Nombres/canciones con comillas, acentos o `&` (p. ej. `Simón Bolívar`, `R&B`) → la consulta debe ir codificada y el JSON correctamente decodificado (`html.unescape`). Prueba en Task 1 y Task 2.
2. API sin resultados o que falla/expira (JSONP sin respuesta) → pasa al siguiente paso de la cadena con timeout de 6 s, nunca se cuelga. Prueba en Task 2.
3. Mover el mouse sobre muchos nodos seguidos → solo se dispara el zoom si el mismo nodo se mantiene 500 ms. Verificación manual en Task 4.
4. Pasar de un género a otro mientras suena → el audio anterior se detiene y una respuesta tardía de la búsqueda anterior no sobrescribe la actual. Prueba (token de petición) en Task 2.
5. Sin WebGL o pantalla táctil → mensaje si no hay WebGL; en táctil, tap = selección. Manual en Task 4.

---

### Task 1: Scaffold + datos

**Files:** Create `package.json`, `vite.config.js`, `index.html`, `src/style.css`, `src/main.js` (stub), `scripts/extract.py`, `public/genres.json`, `.gitignore`

**Produces:** `public/genres.json` = `{"fields":["name","x","y","z","color","pop","artist","track"],"rows":[[...],...]}` con x,y,z normalizados a [-1,1] (y estirada ×3 al usarse), `color` "#rrggbb", `pop` 0..1, `artist`/`track` strings.

- [ ] `extract.py ORIGINAL_HTML OUT_JSON`: regex sobre `<div id=itemN ...>`; `title="e.g. ARTIST &quot;TRACK&quot;"` → artista = antes de la primera `"`, track = entre la primera y la última `"`; `html.unescape`. z = hue del color normalizado. Al final `assert len(rows) == 6291` y un caso fijo (`rock` → `Black Sabbath`, `Paranoid - 2012 - Remaster`).
- [ ] Ejecutar: `python3 scripts/extract.py <orig>/index.html public/genres.json` → imprime `6291`.
- [ ] `npm install`; `npm run build` → OK.
- [ ] Commit.

### Task 2: Música (`src/music.js`)

**Produces:** `findTrack(genre: {name, artist, track}, {jsonp}?) -> Promise<{title, artist, cover, preview, source} | null>`; `jsonp(url, timeoutMs=6000) -> Promise<any>`.

Cadena (primer resultado con `preview`): Deezer `search?q=artist:"A" track:"T"` → iTunes `term=A T&entity=song` → Deezer `q=A` → iTunes `term=A` → Deezer `q=GENRE` → iTunes `term=GENRE`. Caché por nombre de género (`Map`).

- [ ] Test `tests/music.test.js` (node --test, `jsonp` inyectado): (a) Deezer exacto → `source:'deezer'`; (b) Deezer vacío, iTunes con resultado → `source:'itunes'`, `cover` con `600x600`; (c) todo vacío/rechazado → `null`; (d) la URL de Deezer contiene `encodeURIComponent` del nombre con acentos; (e) segunda llamada para el mismo género usa caché (jsonp no se llama de nuevo).
- [ ] Ver fallar → implementar → ver pasar: `npm test`.
- [ ] Commit.

### Task 3: Escena + red (`src/scene.js`, `src/network.js`)

**Produces:** `createScene(canvas) -> {renderer, scene, camera, controls, composer, render(dt)}`; `createNetwork(data, scene) -> {mesh, positions: Float32Array, colors, count, setHover(i|-1), update(t, camera)}`.

- Nodo: `InstancedMesh(IcosahedronGeometry(1,1), MeshBasicMaterial)`, escala `0.004 + pop*0.012` en un espacio ~2×6×2 (y ×3).
- Aristas: kNN k=3 por grilla espacial (no O(n²)), dedupe; `LineSegments` con `ShaderMaterial` que anima pulso: atributo `aT` (0 en un extremo, 1 en otro) y `aSeed`; brillo = `smoothstep` alrededor de `fract(time*speed+seed)`.
- Partículas de fondo, `FogExp2`, `UnrealBloomPass`.
- Etiquetas: pool de 160 sprites con `CanvasTexture`; cada 250 ms se asignan a los nodos de mayor `pop / distancia²` dentro del frustum.
- [ ] Verificación: `npm run dev` + captura con Playwright → se ve la red, fps > 30 en headless (log de frame time).
- [ ] Commit.

### Task 4: Interacción (`src/interaction.js`)

**Produces:** `createInteraction({camera, controls, network, canvas, onSelect(i), onExit()}) -> {flyTo(i), update(dt)}`.

- Raycast a `network.mesh` (umbral por instancia, throttle por frame). Hover → `setHover(i)` y el cursor "magnético": un anillo DOM que se desliza hacia la proyección del nodo.
- Dwell 500 ms sobre el mismo `i` → `flyTo(i)`: lerp de `camera.position` y `controls.target` con easeInOutCubic en 1.2 s hacia `nodo + dirección actual * 0.08` → `onSelect(i)`.
- Esc / doble clic en vacío → alejar y `onExit()`. Buscador `<input list>` con datalist de nombres → `flyTo`.
- Táctil: tap = selección inmediata.
- [ ] Verificación Playwright: hover simulado sobre la proyección de un nodo 600 ms → la cámara se mueve y se llama `onSelect`.
- [ ] Commit.

### Task 5: Reproductor 3D (`src/player.js`)

**Produces:** `createPlayer(scene, camera) -> {open(i, genre, positionVec3), close(), update(dt)}`.

- Grupo 3D junto al nodo, mirando a la cámara: disco (`CylinderGeometry`) con portada como textura y surcos, girando al sonar; anillo de 64 barras escaladas por `AnalyserNode` (si `createMediaElementSource` falla por CORS → barras simuladas con seno); aparición con escala 0→1 y fade.
- Panel DOM (título, artista, género, fuente, play/pausa, estado "Buscando…" / "Sin preview disponible").
- `<audio crossOrigin="anonymous">` único; se usa un token para ignorar respuestas tardías.
- [ ] Verificación Playwright con `findTrack` simulado (preview = wav local) → el panel muestra título/artista y el disco aparece.
- [ ] Commit.

### Task 6: Publicación

**Files:** `.github/workflows/pages.yml`, `README.md`

- On push a `claude/sharp-cerf-886mza` y `main` + `workflow_dispatch`: checkout → setup-node 22 → `npm ci` → `npm test` → `npm run build` → `upload-pages-artifact` (`dist`) → `deploy-pages`. Permisos `pages: write`, `id-token: write`.
- [ ] `npm ci && npm test && npm run build` local → OK. Push. Revisar la corrida del workflow.
- [ ] Commit.
