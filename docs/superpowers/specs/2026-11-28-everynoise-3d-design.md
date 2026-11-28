# Every Noise 3D: diseño

## Intención
Una versión de *Every Noise at Once* (https://quint-t.github.io/Every-Noise-at-Once/) donde los ~6,291
géneros musicales se exploran como una red neuronal 3D animada. Si te quedas un momento encima de un
género, la cámara hace un zoom "magnético" hacia él y se abre un reproductor 3D con la canción, el
artista y la portada, sonando un preview real.

## Metas
- Todos los géneros del original (6,291), con su posición, color y popularidad.
- Red neuronal 3D: nodos brillantes y conexiones (sinapsis) por las que viajan pulsos de luz.
- Hover: el nodo brilla y el cursor se siente "atraído" por él. Si te quedas ~0.5 s, la cámara vuela
  hacia el género y se abre el reproductor.
- Reproductor 3D tipo holograma: portada/vinilo girando, título, artista, visualizador de audio y
  play/pausa.
- Música de una API gratuita sin login, con la mayor cobertura posible.
- Publicado en GitHub Pages desde el repo `eguiajosue/everynoise`.

## No-metas
- Sin cuentas, playlists guardadas ni backend.
- Sin canciones completas: solo los previews de 30 s que dan las APIs.
- No se copia la apariencia del original. Solo se reutilizan sus datos de géneros, citando a everynoise.com.

## Anti-metas (si pasa esto, falló aunque "funcione")
- Que vaya a menos de ~30 fps en una laptop normal.
- Que la cámara salte sola al solo mover el mouse.
- Que la mayoría de los géneros no tenga música.

## Restricciones
- Vite + JavaScript (sin framework), con Three.js instalado por npm. `vite build` genera un sitio
  estático; `base` se configura como `/everynoise/` para GitHub Pages.
- El entorno de desarrollo no puede llamar a Deezer ni a iTunes. Las pruebas usan respuestas simuladas
  y la prueba real se hace en el sitio publicado.

## Enfoques considerados
- **A. Three.js directo, estructurado con Vite (elegido por el usuario).** Mejor rendimiento con 6k
  nodos (InstancedMesh + shaders) y control total del estilo. Vite aporta módulos ordenados, servidor
  de desarrollo con recarga en vivo y un build optimizado.
- B. React Three Fiber + Vite: agrega React y un build sin beneficio para una app de una sola escena.
- C. 3d-force-graph: la física con 6k nodos y ~19k conexiones se pone lenta, se pierde el mapa con
  significado del original y es difícil de personalizar.

## Decisiones del usuario
- Todos los géneros (~6,000).
- La API con más canciones para cubrir todos los géneros.
- Hover breve (~0.5 s) y luego zoom.
- Estilo neón oscuro / sci-fi.
- Usar Vite para estructurar el proyecto.

## Diseño (propuesta de Claude)
**Datos.** Un script (`scripts/extract.py`) lee el `index.html` del original y genera
`public/genres.json`: nombre, x, y, color, popularidad (font-size), artista y canción de ejemplo.
Se corre una vez y el JSON se sube al repo.

**Espacio 3D.** x e y del mapa original, normalizados a una caja de proporción ~1:3 (el original es
de 1500×22648 px). z sale del color, que en Every Noise codifica otros atributos acústicos, así que
los géneros que suenan parecido quedan cerca. El tamaño del nodo depende de la popularidad.

**Red.** Cada nodo se conecta con sus 3 vecinos más cercanos en 3D (~19k líneas, en una sola
geometría). Un shader anima pulsos que viajan por las líneas. Hay brillo (UnrealBloomPass), niebla y
deriva y rotación lentas.

**Etiquetas.** Se muestran como sprites de texto solo para los géneros más populares, para los
cercanos a la cámara y para el que está en hover (con un tope de ~200 a la vez para cuidar el
rendimiento).

**Interacción.** Un raycast sobre las instancias detecta el nodo bajo el cursor. El nodo crece y
brilla, y sus conexiones se iluminan. Tras 0.5 s de hover se hace el zoom: la cámara interpola con
easing hacia el nodo. Hay OrbitControls para rotar y alejarse, Esc o clic en el fondo para salir, y un
buscador de géneros que también vuela hacia el elegido.

**Música.** Búsqueda en este orden, quedándose con el primer resultado que tenga preview:
1. Deezer `artist:"X" track:"Y"` (por JSONP, porque Deezer no manda CORS).
2. iTunes Search `X Y` (por JSONP con `callback`).
3. Solo el artista, en Deezer y luego en iTunes.
4. El nombre del género como texto.

Los resultados se guardan en memoria. Si nada funciona, el reproductor dice "Sin preview disponible".

**Reproductor 3D.** Aparece junto al nodo, con escala y fade de entrada:
- un disco/vinilo con la portada como textura, girando mientras suena;
- un anillo de barras que reaccionan al audio (Web Audio AnalyserNode);
- un panel con título, artista y género, con play/pausa.

Si el navegador bloquea el análisis del audio (CORS del MP3), las barras pasan a una animación
simulada y el audio sigue sonando. Como el navegador pide un gesto del usuario antes del primer audio,
hay una pantalla de inicio con el botón "Entrar".

**Publicación.** Un workflow de GitHub Actions se dispara con push a la rama de trabajo: corre
`npm ci && npm run build` y publica `dist/` con `deploy-pages`. Una sola vez, el usuario activa Settings → Pages → Source: GitHub Actions.

**Archivos.**
```
index.html               pantalla de inicio, buscador, contenedor del canvas
vite.config.js           base: '/everynoise/'
package.json             three, vite
src/main.js              arranque y bucle de render
src/scene.js             renderer, cámara, bloom, controles
src/network.js           nodos instanciados, conexiones, pulsos, etiquetas
src/interaction.js       hover, atracción magnética, vuelo de cámara, buscador
src/player.js            reproductor 3D y visualizador
src/music.js             Deezer/iTunes por JSONP, con caché
src/style.css
public/genres.json       datos (se carga con fetch)
scripts/extract.py       genera public/genres.json desde el original
tests/music.test.js      prueba de la cadena de búsqueda con APIs simuladas (node --test)
.github/workflows/pages.yml
```

## A criterio del constructor
Colores exactos del bloom, curvas de easing, tamaños de nodo y etiqueta, y el estilo visual del panel.

## Cambio 2 (pedido por el usuario): sectores, filtros, brillo y desenfoque
- La red se divide en **19 sectores** (géneros generales: Metal, Rock, Pop, Hip Hop, Electrónica, Latina…),
  definidos en `scripts/families.py` por palabras clave. Los géneros sin coincidencia toman el sector
  mayoritario de sus vecinos en el mapa sonoro original.
- **Jerarquía por nombre:** el padre de un género es el género más largo del mismo sector contenido en su
  nombre (*depressive black metal → black metal → metal*). Cada sector es una "neurona": su núcleo al centro
  y las ramas hacia afuera. Las conexiones son padre↔hijo, más 2 enlaces entre núcleos vecinos. Esto
  reemplaza la conexión por vecinos cercanos (kNN) y el mapa x/y del original.
- **Panel de filtros** (árbol perezoso) y buscador: atenúan los demás sectores, muestran la ruta y hacen
  resplandecer la orbe elegida con un pulso suave; la cámara la encuadra sin abrir el reproductor.
- **Orbes** con iluminación (MeshStandardMaterial) y bloom suave (umbral 0.55) para que no deslumbren.
- **Profundidad de campo** (BokehPass) solo mientras se hace zoom a una orbe: el fondo se difumina.

## Cambio 3 (pedido por el usuario): universo, galaxias, sistemas y estrellas; hasta 10k géneros
- **Universo:** cada género general es una galaxia (espiral de 2 y 4 brazos, barrada, elíptica, anillo,
  irregular), con polvo luminoso, carriles de polvo oscuro, nebulosas H-II y un núcleo. Las galaxias rotan
  lento, y se detienen al apuntar, en órbita o con filtro.
- **Sistemas:** los subgéneros con hijos son soles; sus hijos son planetas con anillo de órbita, y los nietos
  son lunas. En órbita los planetas giran. Los demás géneros son estrellas con color de cuerpo negro por
  clase espectral (O/B…M) y tamaño según popularidad.
- **Fondo:** raymarch ligero de fbm (nebulosas volumétricas) + campo de estrellas. La calidad es adaptativa:
  si va a menos de ~33 fps, primero baja la resolución y luego los pasos del raymarch.
- **Disco en la estrella:** la estrella enfocada se convierte en el disco del reproductor. En órbita no se
  puede elegir otra estrella: hay que alejarse (zoom out) para salir de órbita.
- El layout vive en `src/universe/layout.js` (puro, con pruebas). Python solo arma familias y jerarquía.
- **Géneros extra:** `scripts/fetch_extra.py` (MusicBrainz + Wikidata con padres "subclase de") corre en CI,
  y `extract.py` los combina (sin repetidos, sector por padre o palabra clave) con un tope de 10,000.

## Cambio 4 (pedido por el usuario): videojuego con nave
- **Nave procedural** (`src/game/ship.js`): torno + alas extruidas + cabina + motores con llama, luces de
  navegación y estela. Vuelo arcade: W/S acelerar/frenar, A/D girar, mouse con pointer lock, Shift turbo.
  En celular, joystick y botones. Cámara de persecución que abre el FOV en turbo.
- **Modos** (`src/game/game.js`): vuelo, piloto automático (árbol, buscador o clic en el mapa) y órbita (E
  cerca de la estrella marcada; se sale con W, E, Esc o alejándote).
- **Descubrir:** las estrellas empiezan grises y sin nombre; al pasar cerca se revelan, aparece un aviso y suena
  un preview (como máximo uno cada 12 s, si no suena otra cosa). El progreso se guarda por nombre en localStorage.
- **Minimapa:** radar relativo a la nave con flechas hacia cada galaxia; mapa del universo con M (los nombres
  se revelan al descubrir algo en la galaxia, con % explorado; clic para ir con piloto automático).
- **Carga procedural por cercanía:** cada galaxia arranca con polvo ligero; el detalle completo se genera en un
  Web Worker cuando te acercas y se libera al alejarte. Pantalla de carga con progreso.
