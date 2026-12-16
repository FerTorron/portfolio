# Vice Aires — Portfolio de Fernando Torrón

> Leer este documento al inicio de cada sesión.

## El proyecto

Portfolio personal de Fernando Torrón (CTO en Reclee, desarrollador fullstack).
Tiene dos caras que comparten la misma fuente de contenido:

1. **Versión lectura (`/`)**: portfolio clásico, scroll vertical, HTML estático.
2. **Versión jugable (`/vice-aires`)**: un juego en 3D con estética pixel art donde
   recorrés una ciudad, entrás a los edificios y cada uno te cuenta una parte del
   trabajo.

**Arrancamos por el juego.** La versión lectura queda para después (hay un diseño
aparte que se integra más adelante). Por ahora `/` es un placeholder mínimo. Todo
el esfuerzo de las primeras sesiones va a `/vice-aires`.

## El mundo: Vice Aires

Ciudad ficticia que fusiona Buenos Aires y Miami. No es Miami con un obelisco
agregado: los dos lugares están mezclados dentro de cada elemento.

- El Obelisco rodeado de palmeras.
- Avenida muy ancha (la 9 de Julio) como eje del mapa.
- Colectivos porteños pintados en rosa, turquesa y durazno, con franjas art decó.
- Fachadas híbridas: arriba balcones de hierro forjado y molduras francesas,
  abajo marquesinas rayadas y neón tipo Ocean Drive.
- Kiosco de diarios con cartel de neón. Un flamenco parado en un semáforo.
- Siempre en hora dorada: sol bajo, sombras largas, cielo en degradé.

Es luminoso y cálido. **NO es synthwave**: nada de grillas en perspectiva, soles
partidos en franjas, glow neón sobre negro, glitch ni CRT.

### Paleta (tokens CSS, usar siempre estos)

| Claros | Oscuros | Acentos |
|---|---|---|
| `--cream: #FFF3E0` | `--night: #1A0F2E` | `--pink: #FF2E88` |
| `--sand: #FFE4C4` | `--panel: #2A1A45` | `--coral: #FF6B8A` |
| `--peach: #FFC9A3` | `--line: #3A2758` | `--orange: #FF8A3D` |
| `--sky: #7FD3E8` | | `--amber: #FFC24B` |
| | | `--teal: #16C2C2` |
| | | `--violet: #7B3FE4` |

- **Degradé de atardecer:** `#7B3FE4 → #FF2E88 → #FF8A3D → #FFC24B`
- **Tipografías (todas OFL):** Anton o Archivo Black para display, Inter para
  cuerpo, JetBrains Mono para HUD y datos técnicos.

## Stack

- Astro 7 + TypeScript estricto (`astro/tsconfigs/strictest`). Content collections
  como fuente única de contenido. (El brief original decía Astro 5; se actualizó a
  la última versión al rehacer el repo.)
- React solo en islas (el juego y los componentes de ficha compartidos).
- three.js. `EffectComposer` + `RenderPixelatedPass` (viene en los ejemplos
  oficiales de three; no escribir un shader propio para eso).
- Zustand para el estado del juego.
- Howler para audio.
- Tailwind para HUD y overlays.
- Sin motor de física: colisiones AABB contra una grilla booleana propia.
- Deploy en Vercel.

**Restricción dura:** todo el proyecto usa solo herramientas y assets gratuitos.
Nada de licencias pagas. Assets de Kenney (CC0), OpenGameArt filtrando CC0,
freesound (CC0), Pixabay. Sprites propios en LibreSprite o Piskel. Modelos propios
en Blockbench. Mantener `CREDITS.md` desde el primer asset externo, con archivo,
autor, licencia y link.

## Estructura del repo

```
src/
  content/
    proyectos/        reclee.md, mi-lavadero.md, tocapp.md, pip.md, blue-hour.md
    experiencia/
    config.ts         schemas zod; cada entrada tiene campo `ubicacion`
  pages/
    index.astro          placeholder por ahora
    vice-aires.astro     monta <Game client:only="react" data={...} />
  components/
    shared/           ProyectoCard.tsx, ExperienciaCard.tsx (React, los usan
                      tanto la home como los overlays del juego)
  game/
    core/             engine.ts, camera.ts, loop.ts, pixelation.ts
    world/            city.ts, collision.ts, zones.ts, daycycle.ts
    entities/         player.ts, sprite.ts, bus.ts
    hud/              HUD.tsx, Minimap.tsx, Prompt.tsx, RespectBar.tsx
    audio/            audio.ts
    state/            store.ts
  assets/game/        models/, sprites/, textures/, audio/
docs/
  PROYECTO.md
CREDITS.md
```

**Regla de oro:** el juego no reimplementa el contenido. `vice-aires.astro` hace
`getCollection()` en build time y pasa los datos como props a la isla. Cuando el
jugador entra a un edificio, se abre un overlay que renderiza el mismo componente
de `shared/` que va a usar la home. Una sola fuente de verdad.

## Cómo funciona el juego

Cámara ortográfica con rotación fija (≈35° de inclinación, 45° de giro), sigue al
jugador solo en posición, nunca rota. Geometría 3D low poly renderizada a baja
resolución interna y escalada con nearest neighbor: se ve pixel art, pero la
oclusión, las sombras y la profundidad son reales. La técnica se llama **HD-2D**.

- **Personaje y peatones:** sprites 2D en planos orientados a la cámara.
- **Edificios:** cajas con texturas planas de 64x64.
- **Palmeras:** dos planos cruzados en X con sprite con alpha. No son 3D, pero
  proyectan sombra y por eso se leen como 3D.
- **El cielo NO es geometría:** canvas con `alpha: true` y el degradé de atardecer
  en un div CSS detrás. Así el ciclo de día se comparte con la versión lectura.
- `THREE.Fog` con el naranja del horizonte para desvanecer lo lejano.
- **Luz:** una `DirectionalLight` naranja cálida bien rasante con sombras (2048) +
  una `HemisphereLight` con tinte turquesa para que las sombras no sean negras.
  Nada más. Las sombras largas son el 70% del look.
- `InstancedMesh` para todo lo repetido (palmeras, faroles, edificios iguales).

### Dos reglas críticas de render (no negociables)

Definen si se ve profesional o amateur.

1. **Coherencia del píxel.** Resolución interna fija de 480x270. Todo se renderiza
   ahí antes de escalar. Un píxel de sprite = un píxel de la resolución interna.
   Todas las texturas con `magFilter: NearestFilter` y `generateMipmaps: false`.
   Si hay píxeles de dos tamaños distintos en pantalla, está mal.
2. **Sin temblequeo de cámara.** Redondear la posición de la cámara a múltiplos del
   tamaño de píxel antes de cada render. Sin esto los bordes hierven al moverse y
   parece que la técnica no sirve.

### Mapa (cada ubicación es una sección del portfolio)

| Ubicación | Sección |
|---|---|
| El Obelisco (spawn) | Quién soy, placa con nombre y rol |
| Torre Reclee | Experiencia laboral |
| El Lavadero | Mi Lavadero (SaaS propio) |
| Pip (el local de la palta; Fer no quiere que diga "Paltería") | pip (app en Google Play) |
| Estudio de fotografía | Blue Hour |
| Local con marquesina | Odex Motor (antes TocApp, que ya no va) |
| La cabina telefónica | Contacto |
| El taller | Flujo de desarrollo asistido por IA |
| Club de Sospechosos (ex joyería) | Club de Sospechosos |
| La Ferretería | Freelance (e-commerce de la distribuidora) |

### HUD

HTML + CSS por encima del canvas, no dentro del 3D.

- Minimapa circular abajo a la izquierda con pines.
- Barra de "Respeto" arriba a la derecha que se llena al visitar zonas; al 100% se
  desbloquea la descarga del CV.
- Prompt de tecla (E) abajo al centro al estar en una zona.

### Personajes editables

Los sprites se dibujan con colores índice (magenta puro = piel, verde puro =
remera, azul puro = pelo). Un fragment shader corto reemplaza cada color índice por
el elegido por el usuario. Un solo spritesheet, infinitas variantes. Sprites de
32x48 px, 4 direcciones, 4-6 frames de caminata.

### Performance

- Assets por debajo de 8 MB total.
- 60 fps en una notebook común.
- En mobile el juego es opcional con controles táctiles; la experiencia por
  defecto ahí va a ser la versión lectura.

## Dirección de Fer para la ciudad (2026-09-11)

Pedidos explícitos al cerrar el Hito 2, que mandan sobre el brief original:

- **Forma de trabajo:** hacer los Hitos 3, 4 y 5 de punta a punta sin frenar a pedir
  aprobación, y volver con el proyecto terminado. No pushear ni deployar.
- **La 9 de Julio literal:** calles bien anchas, locales de cada lado, el Obelisco
  grande en el medio y adelante.
- **La calle viva:** autos y colectivos circulando, NPCs caminando.
- **Torre Reclee:** con el logo de Reclee en pixel art.
- **El Lavadero (Mi Lavadero, SaaS):** un lavadero de autos literal, portón abierto
  con un auto adentro y un NPC lavándolo.
- **pip:** no un kiosco sino una tienda que vende solo paltas (el logo y los
  personajes de pip son paltas).
- **TocApp:** es para negocios; su local es un comercio con marquesina.
- **Tamaños:** revisar proporciones (el personaje se ve grande y la palmera chica).
- **Girar la cámara** (pedido después del Hito 5): tocar R y gira 90°, 4 toques
  vuelven a la vista inicial.
- **Mapa grande** con una tecla: toda la ciudad, zoom, navegar e índice de lugares. Manda sobre el "nunca rota" del brief. Próximo paso
  anunciado: mejorar el personaje después de probar el juego.
- **Reloj** arriba a la derecha: la luz sigue la hora y se puede adelantar.
- **El Obelisco como el real** (con fotos): en el centro de una plaza con más espacio,
  las calles dándole la vuelta, el cartel "BA" de plantas y el mástil.
- **"Todo lo que falta" para la ciudad**, menos el detalle propio de cada lugar (queda
  para después): calle viva (tránsito en las transversales, peatones que cruzan,
  paradas de colectivo, luces de noche, descapotable y colectivo fileteado),
  personaje y NPCs variados con perros y palomas, guía al llegar, secretos,
  costanera con playa, carrito de choripán, techos con vida, mural, lluvia y viento,
  modo foto y sonido por zonas.
- **Próximo, elegido por Fer de la lista de ideas (2026-09-12):**
  - **Teléfono** con todo: apps de proyectos, mensajes (Tito, clientes, recomendaciones),
    contactos, mapa, cámara y galería de postales, clima y hora, llamada en el Obelisco
    para el CV, y la **radio se usa desde el teléfono** (hoy es un botón del HUD).
  - **Recorrido rápido en colectivo** y el **colectivo como viaje rápido** entre paradas.
  - **Álbum de figuritas** (tecnologías escondidas por la ciudad).
  - **Subte** junto al Obelisco.
  - **Entorno:** noche más viva con repartidores en moto y bici con la mochila cuadrada
    roja (tipo PedidosYa, sin logo), cielo (nubes, aviones, estrellas y luna), más
    detalles y más sonidos.
  - **Pantalla de carga** mejor.
  - **Todavía no:** textos reales (Fer no sabe qué poner) ni el resto de la lista.
- **Después, de la segunda lluvia de ideas (2026-09-12):** avatar único por nombre y sexo
  con su DNI, y modo liviano (hechos, ver "DNI de Vice Aires y modo liviano"). Para cuando
  haya base de datos: un tablero en la playa con el número de visitantes y sus nombres.
  Clima real: no por ahora (la hora ya es la de quien mira).

## Decisiones técnicas y hallazgos

Registro de lo decidido o descubierto en cada sesión. Leer antes de tocar el render.

### Setup (sesión 1)

- **Versiones:** Astro 7.3, React 19, three 0.186, Tailwind 4.3, Zustand 5, Zod 4,
  TypeScript 6 (`@astrojs/check` todavía no soporta TS 7). Gestor: pnpm.
- **Colecciones:** el config vive en `src/content.config.ts` (no en
  `src/content/config.ts`), con loader `glob` y `z` importado de `astro/zod`.
  Las ubicaciones válidas están en `src/lib/ubicaciones.ts`.
- **Contenido serializable:** `src/lib/contenido.ts` (`getContenido()`) convierte
  las colecciones en datos planos (fechas ISO, markdown ya renderizado en `html`).
  Lo consumen la isla del juego y, más adelante, la home.
- **Tailwind 4:** va por `@tailwindcss/vite`, sin `tailwind.config`. Los tokens
  están en `src/styles/global.css` y la paleta por defecto de Tailwind está
  desactivada: solo existen las clases de los tokens. Tailwind genera únicamente
  las clases que aparecen en el código.
- **Paleta en el juego:** `src/game/core/palette.ts` lee los tokens CSS en runtime.
  No se duplican valores en TypeScript.
- **Tipografías:** Anton (display), Inter y JetBrains Mono, servidas desde el sitio
  con Fontsource.
- **Node:** Astro 7 pide Node ≥ 22.12 y no soporta oficialmente versiones impares.

### Render (Hito 0)

- **Resolución interna:** altura objetivo 270 con escala entera
  `k = round(altoFísico / 270)`; la interna sale de `ceil(pantalla / k)` y el buffer
  mide exactamente interna × k (el sobrante, menos de k px, se recorta). En 1080p,
  y también en 1536×864 al 125%, da 480×270 exacto. `RenderPixelatedPass` trunca
  `ancho / pixelSize`: si el buffer no es múltiplo, aparecen columnas de dos anchos.
- **Tamaño físico del canvas:** se mide con `devicePixelContentBoxSize`, pero se
  descarta si difiere más de 1 px de `contentRect × devicePixelRatio` (la emulación
  de DPR de DevTools devuelve píxeles CSS y el canvas no cubría la pantalla).
- **PPU = 16:** 16 píxeles internos por unidad de mundo. Un sprite de 32×48 mide
  2×3 unidades; una fachada de 64 px cubre 4 unidades (un piso).
- **Sombras: `BasicShadowMap` obligatorio.** El `PCFShadowMap` de three 0.186 rota
  sus muestras con ruido anclado a `gl_FragCoord`: al desplazarse la cámara las
  penumbras hierven aunque haya snap (medido: 98,3% de píxeles idénticos con PCF
  contra 100% con Basic). `PCFSoftShadowMap` ya no existe en three.
- **Contornos de `RenderPixelatedPass` apagados:** la pasada de normales usa
  `MeshNormalMaterial`, que ignora `alphaTest`, y marcaría el rectángulo completo
  de cada sprite. Ojo: three hace `options.normalEdgeStrength || 0.3`, así que
  pasar 0 en el constructor no los apaga; se asignan después de construir.
- **Alpha de los contornos:** el shader del pass multiplicaba también el alpha
  (`texel * Strength`) y con canvas transparente dejaba halos o agujeros contra el
  cielo. `pixelation.ts` reemplaza esa única línea por
  `vec4(texel.rgb * Strength, texel.a)` y avisa en consola si three la cambia.
- **Shadow map una vez por frame:** el pass renderiza la escena dos veces (color y
  normales); con `shadowMap.autoUpdate = false` y `needsUpdate = true` en
  `renderNow()` el mapa de 2048² no se regenera dos veces. Los buffers del composer
  van sin depth buffer.
- **Fallback:** si WebGL no arranca, la isla muestra un link a la versión lectura.
- **Sin tone mapping:** `NoToneMapping`, para no correr los colores de la paleta.
- **Exposición:** `MeshLambertMaterial` divide la luz directa por π y con sol
  rasante el piso recibe sen(elevación). Por eso las intensidades son altas.
- **Look por defecto** (elegido comparando capturas): sol a 22° de elevación,
  azimut −30°, intensidad 6, color `--orange` aclarado 35% hacia `--cream`;
  hemisférica cielo `--sky` / suelo `--peach` a 1,4; fog `--orange` de +12 a +50
  desde el foco. Con `--teal` puro en la hemisférica las sombras sobre la arena se
  ven verdes; con intensidad 2–3 el piso queda caqui.
- **El cielo casi no se ve.** Con cámara ortográfica a 35° el piso llena la
  pantalla: el degradé solo aparece donde el mundo termina dentro del cuadro.
  Implicancia para el Hito 3: el borde lejano del mapa (arriba en pantalla) tiene
  que ser costa u horizonte.
- **Fog:** `THREE.Fog` es lineal (near/far, no densidad). En el panel se miden desde
  el foco de la cámara.
- **"1 píxel de sprite = 1 píxel interno"** se cumple exacto solo en planos
  enfrentados a la cámara (medido: palmera de 29 px de ancho → 29 px). El alto se
  comprime por cos 35° y el piso por sen 35°; es propio de la técnica.
- **Rotar la cámara hace vibrar los bordes mientras gira**, haya snap o no. Por eso
  el juego solo gira de a 90° con una animación corta y siempre queda quieto en
  45° + k·90° (ver "Giro de cámara"). La órbita continua del panel es para mirar.
- **Palmeras:** cada plano del cruce lleva su cara trasera explícita (con U
  espejada) en vez de `DoubleSide`, así las normales pueden apuntar hacia arriba
  en las dos caras y ningún plano queda negro.

### Movimiento (Hito 1)

- **Controles relativos a la pantalla:** W es arriba en pantalla (en el mundo,
  diagonal respecto de las calles). 8 direcciones con velocidad normalizada; en
  diagonal el sprite usa la vista lateral. Teclas por `event.code` (funciona en
  AZERTY). Se sueltan todas en `blur`, al ocultar la pestaña y con cualquier tecla
  con Cmd (en macOS no llegan los `keyup` mientras Cmd está apretado). Un campo de
  texto o un select enfocados se quedan con las teclas; un checkbox o botón, no.
- **Input en fase de captura:** lil-gui corta la propagación de `keydown`/`keyup`
  dentro del panel (`lil-gui.esm.js:89-90`). Escuchando en burbujeo, WASD dejaba de
  andar con un checkbox enfocado y, peor, un `keyup` soltado adentro del panel se
  perdía y el personaje caminaba solo. Cualquier UI futura que corte eventos
  tiene el mismo efecto: el input del juego siempre en captura.
- **Sprite del jugador** (`entities/art/player-sheet.ts`): generado por código,
  32×48 por frame. Filas: abajo, izquierda, derecha (espejo de izquierda), arriba.
  Columnas: quieto + 4 de caminata. Cabezas como grillas de texto, cuerpo por
  rectángulos, contorno automático en `--line`. Reemplazable por un PNG con el
  mismo layout.
- **Colores índice** (`entities/palette-swap.ts`): piel `#FF00FF`/`#800080`,
  remera `#00FF00`/`#008000`, pelo `#0000FF`/`#000080` (base/sombra). El shader los
  reemplaza después de muestrear la textura; la sombra de cada zona es el color
  elegido mezclado 40% con `--line`.
- **Regla 1 en sprites:** plano vertical de 2 × (3 / cos 35°) unidades: visto desde
  la cámara mide exactamente 32×48 px. Su posición de dibujo se redondea con
  `IsoCamera.snapToPixelGrid`, igual que la cámara. La resolución interna es
  siempre par (si no, el centro cae en medio de un píxel) y lleva 1 px de margen
  por lado. Medido: silueta idéntica al spritesheet en 352 posiciones.
- **Sombra de sprites:** un `customDepthMaterial` gira el plano hacia el sol solo en
  la pasada de sombra (si no, con sol de costado la sombra es una línea). Requiere
  `shadowSide = DoubleSide`: sin eso three dibuja solo caras traseras en la pasada
  de sombra. Las capas no sirven para un objeto "solo sombra": `WebGLShadowMap`
  compara las capas contra la cámara principal.
- **Sombra recibida en un punto:** el sprite consulta el shadow map en un único
  punto (1 u de altura, 0,35 u hacia el sol) para no partirse al medio en el borde
  de una sombra ni sombrearse a sí mismo.
- **Sesgo de profundidad:** el sprite se adelanta 0,25 u hacia la cámara en clip
  space (en ortográfica no cambia dónde se ve). Medido contra 6 posiciones pegadas a
  paredes y 8 junto a palmeras: sin sesgo se mete en el muro (88 px mal); desde 0,1
  no. Con 0,5 o más queda delante de hojas que deberían taparlo (1 u: 80 px mal).
  Detrás de un edificio queda 100% tapado. Ajustable en el panel.
- **Animación por distancia:** un frame cada 0,45 u recorridas; quieto = frame 0.
- **Colisiones** (`world/collision.ts`): grilla de celdas de 1 u, caja de pies de
  0,8 × 0,8, resolución eje por eje (se desliza contra paredes) y subpasos de media
  celda (no atraviesa paredes con frames lentos). Fuera de la grilla está
  bloqueado. Una caja que ya está superpuesta puede salir pero no meterse más
  adentro. Tests en `collision.test.ts` (`pnpm test`).
- **Scroll subpíxel** (opción del panel, apagada): renderiza con la cámara alineada
  y corre el canvas la fracción restante en píxeles físicos enteros. Cumple la
  coherencia de píxel a DPR 1 y 1,25, pero el personaje que la cámara sigue oscila
  hasta medio píxel interno alrededor del centro. Decidir mirándolo.

### Zonas (Hito 2)

- **Colección `lugares`** (`src/content/lugares/*.md`): un lugar por ubicación con
  nombre en Vice Aires, sección del portfolio, verbo del prompt (`accion`), bajada,
  `links` y cuerpo en markdown para las secciones de texto (bio, contacto, flujo
  con IA). `src/lib/lugares.ts` hace fallar el build si falta o sobra uno.
- **Ojo con el servidor de desarrollo:** al agregar una colección nueva en
  `content.config.ts` hay que reiniciar `pnpm dev`; si no, la colección llega vacía
  (el build y `astro check` sincronizan solos).
- **`LugarContenido`** (`components/shared/`): arma todo lo de una ubicación
  (encabezado, cuerpo, `ExperienciaCard` y `ProyectoCard` de esa ubicación). Lo usa
  el overlay y lo puede usar la home por sección. Las cards usan `h3`.
- **Estado** (`game/state/store.ts`): store vanilla de Zustand creado por instancia
  de `Game`, con `zonaCercana` y `zonaAbierta`. El motor escribe cada frame, pero
  el store devuelve el mismo estado si no cambió: React solo renderiza al cruzar
  una zona (medido: 0 renders caminando, 1 al entrar, 1 al salir).
- **Zonas** (`world/zones.ts`): `ZoneTracker` con radio de entrada 1,5 y de salida
  1,8 (histéresis; medido: 1 cambio en 20 idas y vueltas sobre el borde). Los
  puntos de zona van sobre celdas libres, a 1,5 u de la fachada.
- **Separación entre zonas:** más de 3,3 u (entrada + salida,
  `MIN_ZONE_SEPARATION`). Con menos, se puede estar parado en el anillo de una zona
  sin haber salido del radio de otra, y el prompt muestra el lugar equivocado.
- **Alcanzabilidad real:** `reachableCells` (`world/collision.ts`) recorre la
  grilla desde el spawn; los tests exigen que cada zona se alcance caminando, no
  solo que tenga una posición legal cerca.
- **Links del contenido:** `z.url()` acepta cualquier protocolo (incluso
  `javascript:`). Proyectos solo aceptan `http(s)`; lugares también `mailto:`.
  Solo los `http(s)` abren en pestaña nueva.
- **Cierre por fondo:** un click que empieza o termina dentro de la tarjeta
  (seleccionar texto y soltar afuera) también llega con el `<dialog>` como target.
  Se cierra solo si el `pointerdown` y el `click` caen fuera del rectángulo.
- **Foco al cerrar:** el botón del prompt se oculta (`invisible`) pero no se
  desmonta mientras el overlay está abierto, así el `<dialog>` le devuelve el foco
  si se abrió con un click.
- **Marcadores** (`world/markers.ts`): anillo de 48 px en el piso y flecha de 16 px
  flotante, sin iluminación, en dos `InstancedMesh` (+4 draw calls). El vaivén sube
  de a píxeles internos enteros y la posición pasa por `snapToPixelGrid`.
- **Overlay** (`hud/ZoneOverlay.tsx`): `<dialog>` con `showModal()` (foco atrapado,
  Escape, fondo inerte). Tailwind resetea el margen del dialog: `m-auto` es
  necesario para centrarlo. Dentro de un contenedor `pointer-events-none`, el
  dialog y el botón del prompt necesitan `pointer-events-auto`. Al abrir, el foco
  va al título. Se cierra con E, Escape, el botón o un click en el fondo.
- **Input con overlay abierto:** `KeyboardInput.enabled = false` suelta las teclas y
  deja pasar las flechas para scrollear. E usa `onInteract` e ignora
  `event.repeat` (mantenida abriría y cerraría en loop).
- **Estilo del overlay y las cards:** funcional con los tokens. Se reemplaza cuando
  se integre el diseño de la versión lectura.

### La ciudad (Hito 3)

- **Datos puros:** `world/city/layout.ts` describe la ciudad sin three ni DOM (mapa
  de 180 × 290 u, avenida, cruces, edificios, props, zonas, carriles y recorridos).
  `tilemap.ts` arma la grilla de tiles y la colisión. `city-data.test.ts` exige spawn
  caminable, zonas alcanzables, edificios sin superponerse, carriles sobre calzada y
  recorridos de peatones libres.
- **La 9 de Julio:** veredas de 6 u, dos calzadas de 15 u con el carril de colectivos
  junto al cordón, cantero central de 10 u con palmeras, tres cruces con sendas y
  semáforos, y la vuelta frente a la costanera (playa, agua y cabina) arriba.
- **Resolución interna 360 en la ciudad** (270 en la escena de prueba): en 1080p la
  escala es 3 y la avenida entra en pantalla. Solo se pueden elegir alturas que den
  escala entera.
- **Escalas:** personaje 3 u (≈1,75 m), piso 6 u, palmera 11 u (48×176 px), farol
  9 u, auto 7 × 3,25 u, colectivo 15 × 4 u. Obelisco de 17,5 u más 2,5 de punta: a 360
  px internos mide 262 px y entra entero desde el spawn, que está al noroeste.
- **Solo se ven las caras +x y +z.** Los locales del lado oeste miran a la avenida;
  los del lado este abren a los cruces. Un edificio de altura h tapa el piso hasta
  h unidades detrás en x y en z: por eso la manzana que sigue a cada cruce del lado
  este arranca con una planta baja, el estudio tiene 3 pisos (con 4 tapaba la
  cabina) y el relleno del este no pasa de 3.
- **Carteles:** billboards de frente a la cámara, separados de la pared con
  `Billboard.wallClearance` y con sombra hacia el sol como los sprites. Tienen que
  quedar por debajo de ~7 u: más arriba salen de cuadro desde la vereda. Frente a
  los locales del oeste no hay palmeras ni faroles, que los tapaban.
- **Fachadas** (`facades.ts`): módulos de 64×96 px (4 × 6 u) pintados por código por
  color de pared en un atlas; todos los edificios son un mesh. El lavadero tiene la
  planta baja abierta con paredes y techo interiores; el auto va contra el frente
  (más adentro lo tapa el primer piso).
- **Piso** (`ground.ts`): un plano con los ids de tile en una `DataTexture` y un atlas
  de 16 px; agua animada y borde del mapa desvanecido con dither en coordenadas de
  mundo.
- **Texturas que se repiten:** `canvasTexture` solo activa `RepeatWrapping` si el
  repeat es distinto de 1. El Obelisco lo activa a mano y sus caras, que se angostan,
  llevan U proporcional al ancho (con la misma U arriba los bloques se comprimían).
- **Tránsito** (`traffic.ts`, lógica pura con tests): cada carril es un circuito
  cerrado (`paths.ts`), sin adelantamientos. Cada vehículo calcula un límite cómodo
  (frena a 7 u/s²) y uno duro que no puede pasar: el de adelante, la línea de un
  semáforo y el jugador. En amarillo frena solo quien llega cómodo; en rojo, quien
  todavía puede. El jugador se detecta con 0,8 u de aire adelante y 0,3 u a los
  costados (con más, alguien en el cordón frenaba el carril). Después de 0,9 s
  frenado por el jugador toca bocina.
- **Colectivos en el carril del cordón:** en la vuelta de la costanera los carriles
  son semicírculos concéntricos a 5 u; en el de adentro un colectivo de 15 u le pisaba
  la esquina a los autos del carril vecino. En las vueltas el modelo gira de a 7,5°.
- **Peatones** (`pedestrians.ts`): vueltas rectangulares por veredas, cantero y
  costanera, todos en el mismo sentido (cada lado es una mano). Frenan detrás del de
  adelante y ante el jugador. Usan la hoja del jugador con colores de la paleta al
  azar (sin pelo crema: de frente parece una pelada). Son obstáculo para el jugador,
  igual que los vehículos.
- **Recorte alrededor del jugador** (`world/occlusion.ts`): los fragmentos más cerca
  de la cámara que el personaje (por 2 u) y dentro de un círculo de 64 px se
  descartan con trama Bayer en el borde. Se aplica a edificios y a lo que hay en los
  techos, no al Obelisco (le mordía el borde). El centro sale de la posición del
  sprite ya redondeada y la trama se ancla al centro: con la posición continua el
  borde saltaba un píxel al caminar.
- **Rendimiento medido** (Edge, 1920×1080): 75 fps (tope del monitor), 60–75 draw
  calls, 100% de bloques uniformes. Cada peatón es un draw call más su sombra.

### HUD (Hito 4)

- **Minimapa** (`world/minimap.ts`, puro con tests; `hud/Minimap.tsx`): el mapa a 1 px
  por unidad, girado como la cámara y pintado píxel por píxel en un `ImageData` de
  96 px mostrado al doble con `image-rendering: pixelated`. Pines rosas sin visitar y
  turquesa visitados; los lejanos quedan pegados al borde. Tiene su propio
  `requestAnimationFrame` y lee la posición de un objeto que el motor actualiza, sin
  pasar por React. Se oculta en pantallas chicas y táctiles.
- **Respeto:** cuenta los lugares abiertos (no los que se pisan) y se guarda en
  localStorage (`vice-aires:visitadas`). Al 100% aparece el CV de `CV_URL`
  (`src/lib/perfil.ts`): hoy es el link de Drive del portfolio anterior. Un PDF propio
  en `/public` se descarga; un link externo abre en otra pestaña.
- **Selector de personaje** (tecla C o botón): piel, pelo y remera con tokens de la
  paleta; se guardan los nombres de token (`vice-aires:personaje`), no los hex, así un
  cambio de token no deja colores viejos. El personaje cambia en vivo y la vista
  previa reemplaza los colores índice en un canvas 2D, igual que el shader.
- **Persistencia tolerante:** lo guardado se valida al leer y un localStorage que
  tira (datos de sitio bloqueados) no rompe el juego.

### Pulido (Hito 5)

- **Sonido sin archivos:** `audio/synth.ts` sintetiza WAV en el navegador (ambiente
  de avenida con olas y pájaros en loop con fundido en la costura, pasos, blips,
  arpegios de respeto y bocina) y Howler los reproduce desde data URIs. Los pasos
  suenan en los apoyos (frames 1 y 3). M apaga o prende el sonido y se recuerda.
  Howler desbloquea el audio con la primera tecla o toque.
- **Pantalla de carga:** la misma marca es el fallback estático de Astro mientras
  baja el JS y el overlay de React mientras se arma la ciudad. El arranque espera dos
  frames para que la pantalla llegue a pintarse (armar la ciudad bloquea el hilo) y
  se va cuando hay un frame dibujado.
- **Transiciones:** diálogos, prompt y carga animan con `steps()`, de a saltos como
  el pixel art. Con `prefers-reduced-motion` no hay animaciones.
- **Mobile:** con puntero grueso y hasta 820 px de ancho, `/vice-aires` recomienda la
  versión lectura y no crea el motor; "Jugar igual" o `?jugar` entran igual. Con
  pantalla táctil aparecen un joystick (8 direcciones como el teclado, zona muerta
  del 22%) y un botón E; el minimapa y la ayuda de teclas se ocultan y el prompt sube.
- **Escala en vertical:** la escala entera sale del lado corto de la pantalla. Con la
  altura, un celular de 390×844 a DPR 2 quedaba a escala 5 y mostraba 10 unidades de
  ancho; con el ancho queda a escala 2 y muestra 24.
- **Build:** el chunk del juego (three incluido) pasa los 500 kB y Vite avisa. Es
  esperable y solo baja en `/vice-aires`.

### Plaza de la República

- **Como la real:** el cantero se abre en una isla ovalada de 22 × 44 u alrededor del
  Obelisco y las calzadas la rodean en curva. Todo lo que está afuera del cantero se
  corre hasta 6 u hacia los costados con una curva de coseno entre z 138 y 182
  (`plazaShift` en layout.ts); los edificios de ese tramo retroceden lo mismo y la
  vereda sigue hasta sus fachadas.
- **Una sola deformación para todo:** el shader del piso, `worldTileAt` (colisión,
  minimapa y tests), los carriles (`avenueLoop` con `avenueToWorldX`) y los recorridos
  de peatones parten de la avenida recta y aplican el mismo corrimiento. El
  corrimiento no escala: los texels miden lo mismo y la curva sale píxel a píxel.
- **La isla tiene su propia grilla** en coordenadas reales (`buildPlazaGrid`):
  explanada de losas, césped con flores en las puntas, un camino al medio, un anillo
  de baldosas alrededor del Obelisco y el cordón dibujado analíticamente.
- **Monumentos:** las letras "BA" de seto (cada píxel de la fuente es un cubo)
  corren en diagonal, de frente a la cámara inicial, con colisión en cuadrados a lo
  largo de la diagonal; mástil con la bandera animada (billboard con corrimiento hacia
  la derecha de la pantalla), bancos, kiosco de diarios, faroles y un paseo elíptico
  con peatones.
- **Props corridos pero centrados en su celda:** un farol corrido 3,2 u tocaba dos
  celdas y cortaba el recorrido de peatones de al lado.
- **Cómo se miden las paradas de semáforo:** buscando sobre el recorrido real, porque
  las rectas curvadas miden más.
- **Mapa más largo y bordes que se desvanecen:** el mapa llega a z 290 y los bordes
  que quedan al fondo de la vista (según el giro) se desvanecen contra el cielo con
  una trama: el piso en coordenadas de mundo y edificios, palmeras, mobiliario y
  vehículos en píxeles de pantalla (`world/edge-fade.ts`).

### Giro de cámara

- **Controles:** R gira 90°, siempre hacia el mismo lado: 4 toques vuelven a la vista
  inicial (Fer lo pidió así; Q/E no, porque E es entrar). Botón en el HUD y "Girar" en
  pantallas táctiles. Con un overlay abierto no gira. Tocar de nuevo a mitad de un
  giro encadena otro.
- **Animación de 0,35 s** con easing en `BaseScene.update`; al terminar el ángulo
  queda exacto en 45°, 135°, 225° o 315°. En esos cuatro ángulos los planos que miran
  a la cámara quedan a 45° de las paredes: `Billboard.wallClearance` sirve igual y
  sprites y carteles siguen 1:1 (medido: 100% de bloques uniformes en los cuatro).
- **Lo que depende del giro:** los carteles guardan su posición sin redondear y se
  vuelven a alinear a la grilla nueva (`Billboard.setView`, `Landmarks.setView`); el
  jugador, los peatones, las flechas de zona y el recorte ya se calculaban con el
  ángulo actual; el minimapa recibe el giro y rota con la vista. Los controles de
  movimiento siguen siendo relativos a la pantalla.
- **Fachadas en las cuatro caras:** la cara `front` de cada edificio lleva locales y
  balcones y las demás paredes con ventanas. Los locales comunes del lado este miran a
  la avenida (`-x`) y el relleno del este a su calle lateral; los lugares del este
  siguen abriendo a los cruces para verse con la vista inicial.

### Mapa grande

- **Tecla M** (o click en el minimapa, o el botón "Mapa"): `<dialog>` con la ciudad
  vista desde arriba (x a la derecha, z hacia abajo: la costanera arriba), pines
  numerados de los lugares, nombres de avenida, costanera y río, y el jugador con una
  flecha que marca hacia dónde queda "arriba" en la pantalla del juego. El sonido
  quedó solo con su botón (antes era M).
- **Zoom y arrastre** (`world/map-view.ts`, puro con tests): rueda o pellizco
  anclados al cursor o al centro de los dedos, botones + y −, arrastre con mouse o
  dedo, flechas o WASD, 0 centra en el jugador y "Ver todo". El zoom se guarda
  continuo pero se dibuja redondeado a píxeles físicos enteros por unidad y con
  origen entero: los tiles son bloques parejos. La vista no deja mostrar afuera del
  mapa. Se abre centrada en el jugador.
- **Índice:** los 8 lugares con sección y estado (visitado, destino). Elegir uno
  centra el mapa ahí y muestra su bajada. No abre la ficha: el Respeto se gana yendo.
- **Destino:** "Marcar como destino" deja un rombo violeta en el mapa y en el
  minimapa (pegado al borde si está lejos) hasta que el jugador entra en esa zona.
- Mientras el mapa está abierto el jugador no camina, no gira la cámara y no se
  abren la ficha ni el selector.

### Ciclo de día

- **Reloj** (`world/day-clock.ts`, puro con tests; `hud/Clock.tsx`): arranca en la
  hora local de quien entra. Se despliega con una barra de 0 a 24 h, ±1 h, atajos
  (amanecer, mediodía, golden, noche), velocidades real, x60 y x720, y "volver a la
  hora real". Guarda un ancla (hora real, minuto del juego): no depende de los frames.
- **Luz por hora** (`world/daylight.ts`, puro con tests): keyframes con elevación y
  azimut del sol, color e intensidad, relleno hemisférico, niebla y las cuatro paradas
  del degradé del cielo, siempre con tokens o mezclas de dos tokens. Las 18 h
  reproducen exacto el look ajustado de la ciudad. De noche la direccional hace de
  luna; el cambio sol/luna pasa con la luz casi apagada para que no se vean girar las
  sombras. Los ángulos se interpolan por el camino corto.
- **Se recalcula cada 30 s del reloj del juego** (`City.setTimeOfDay`): ajusta los
  settings de luz y niebla y llama a `applyLight`/`applyFog`, que no recompilan
  materiales. Sigue habiendo un solo sol y una hemisférica.
- **Luces de noche sin luces de three:** en las fachadas, los píxeles de vidrio
  (`--panel`) de algunos módulos suman emisión ámbar; se decide por módulo con un
  atributo al azar, así nunca queda media ventana. Las lámparas de los faroles tienen
  emisión y dejan en el piso un círculo tramado con suma aditiva. Los carteles de neón
  y los semáforos ya eran sin luz y brillan solos.
- La escena de prueba no tiene ciclo de día: sus verificaciones siguen con luz fija.

### Calle viva

- **Semáforos por fase** (`city/signals.ts`, puro con tests): cada cruce alterna
  avenida y transversal, con un segundo en rojo para todos entre una y otra. Los
  peatones que cruzan la avenida tienen paso solo dentro del rojo de la avenida. Los
  semáforos del mobiliario guardan su fase y su cruce.
- **Tránsito en las transversales:** un circuito de mano única baja por la calle
  lateral del este, cruza la avenida por el cruce C, sube por la lateral del oeste y
  vuelve a cruzar por A. Espera en la esquina antes de la vereda. Sus carriles van del
  lado de enfrente de las fachadas que abren a esas calles: quien entra al estudio o al
  taller no corta el paso. Donde la vereda de la avenida cruza la transversal hay una
  senda (`TILE.CROSSWALK_X`, franjas a lo largo de x).
- **Todos se esperan:** los vehículos frenan ante el jugador, los peatones y los
  vehículos del otro circuito; los peatones, ante el jugador y los vehículos. Bocina
  solo si lo frena alguien que se le cruza, no si igual espera el semáforo o al de
  adelante. Un test corre 10 minutos de calle completa y verifica que nadie quede
  trabado. Los puntos del carril que sondea cada vehículo se calculan una vez por
  frame y se reusan con cada obstáculo.
- **Peatones que cruzan** en A y C: una vuelta por las dos sendas de cada cruce, con
  una "puerta" en cada cordón. Sin paso esperan con el frente a 0,4 u del cordón; si el
  semáforo cambia con ellos en la calzada, terminan de cruzar esa mano.
- **Paradas de colectivo** (dos por mano, sobre el carril del cordón): el colectivo
  para con el refugio a la altura de su centro, espera 4 s y la gente sube de a uno
  (`city/bus-stops.ts`, puro con tests). Con la parada libre llegan otros de a poco.
  Refugio con techo, parantes del lado de la vereda sin vidrio (se ve a la gente desde
  la vista inicial), banco y publicidad.
- **Luces de los vehículos:** cada cara pinta un segundo atlas con lo que brilla
  (faros crema, luces traseras rosas, ventanillas y cartel del colectivo ámbar) que va
  como `emissiveMap`, apagado de día. Delante de cada trompa, un haz tramado en el piso
  con suma aditiva, como los círculos de los faroles.
- **Variantes nuevas:** descapotable coral con asientos a la vista y un colectivo
  negro fileteado con volutas y filetes de colores.

### Personaje y NPCs

- **Estilo además de colores:** peinado (corto, largo, rulos, rapado), gorro (gorra o
  sombrero), contextura (media o robusta) y abajo (pantalón, short o pollera). Cada
  combinación es una hoja distinta (`createCharacterSheet`), compartida por estilo
  (`cachedCharacterSheet`); cambiar el estilo reemplaza la imagen de la textura del
  sprite. Se guarda con el personaje; lo guardado antes de los estilos sigue valiendo.
- **Cuarto color editable:** el pantalón usa colores índice cian (`#00ffff`/`#008080`),
  que no chocan con los otros tres ni con ningún token.
- **NPCs variados** (`city/npc-looks.ts`): estilo y colores salen de la semilla de cada
  peatón, así la ciudad es siempre la misma.

### Vida en la ciudad

- **Perros:** el primero de algunas vueltas (costanera, vereda este, paseo del
  Obelisco) pasea uno o dos perros que siguen su recorrido un poco atrás y al costado
  (`Pedestrians.trail`).
- **Palomas** (`city/pigeons.ts`, puro con tests): tres bandadas (plaza, vereda de la
  Torre, playa). Si el jugador se acerca, la bandada entera sale volando lejos de él,
  desaparece y vuelve a bajar a su lugar cuando se fue.
- **Tito, el guía:** parado junto al spawn; con el jugador cerca lo mira y le explica
  el juego en un globo de páginas (fuente pixel, con `¡`, `?` y `,` agregados). El
  globo no usa profundidad: no lo tapan las letras ni el Obelisco.
- **Secretos** (`city/secrets.ts`, puro con tests): un gato en un techo bajo que mueve
  la cola, maúlla si el jugador pasa cerca y duerme de noche; el flamenco del semáforo
  sale a dar una vuelta alrededor del Obelisco si el jugador se queda quieto 15 s cerca;
  una pareja baila tango en la plaza entre las 3 y las 4 de la mañana.

### Costanera, plaza y techos

- **Playa:** sombrillas de dos colores con lonas, torre de guardavidas rosa y celeste,
  bañistas, una rambla de madera (`TILE.BOARDWALK`) entre la arena y la costanera con
  un skater que va y viene (recorrido de peatón con `speed` y `skater`), y un pescador
  con caña en el borde oeste.
- **Carrito de choripán** en la punta sur de la plaza: caja, parrilla, toldo, cartel,
  humo animado y el parrillero.
- **Techos:** según el edificio, antena, soga con ropa colgada o macetas sobre el
  borde +x, donde nunca caen los tanques. Tres carteles de neón en los techos del
  relleno del este, con marcas inventadas.
- **Mural** en la medianera del edificio de 5 pisos que da al cruce A: atardecer con
  el Obelisco, palmeras, sol retro y "VICE AIRES". Un plano con textura apenas delante
  de la cara +z, desde el primer piso (más arriba quedaba fuera de cuadro).

### Lluvia y viento

- **Clima** (`world/weather.ts`, puro con tests): despejado o lluvia, elegido en el
  panel del reloj. La intensidad va de 0 a 1 en 4 s y todo la sigue.
- **Gotas** (`city/rain.ts`): rayitas de 1×6 píxeles alrededor del foco, redondeadas a
  la grilla y de frente a la cámara, con salpicaduras al tocar el piso. Sus
  coordenadas son fijas en el mundo y se repiten alrededor del foco: no resbalan al
  caminar.
- **Piso mojado:** el shader oscurece calzadas y veredas y dibuja charcos por bloques
  de 3 u que crecen con la intensidad, con anillos de gotas a pasos de tiempo.
- **Ciudad bajo la lluvia:** el sol pierde la mitad de su fuerza y la niebla se vuelve
  celeste; dos de cada tres peatones abren el paraguas; el tránsito anda un 35% más
  lento; suena un loop de lluvia sintetizado.
- **Viento en las palmeras:** la copa se corre de a píxeles enteros sobre el eje
  derecho de la pantalla, cuatro pasos por segundo, con fase propia por palmera. Con
  lluvia sopla más fuerte.

### Modo foto

- **Tecla F** (o el botón "Foto"): desaparece el HUD, las flechas y los círculos de
  las zonas; queda una barra abajo para girar, mover la hora, poner lluvia, sacar la
  postal y salir (F o Esc). El jugador puede caminar para encuadrar. No se abre junto a
  otro overlay y los bloquea mientras está activo.
- **Postal** (`hud/postcard.ts`): `Engine.capture` dibuja un frame y copia lo visible a
  un canvas de píxeles internos (un píxel por bloque k×k, leído en la misma tarea que
  el render). Detrás va el cielo con las mismas cuatro paradas del degradé CSS, tramado
  para quedar en la paleta; marco crema con filete, "SALUDOS DESDE VICE AIRES" y la
  hora, el momento del día y el clima con la fuente pixel; todo agrandado ×3 sin
  suavizado. Vista previa con "Descargar" (PNG) y un obturador sintetizado.

### Zoom con la ruedita

- **Escala entera siempre** (`Engine.zoomBy`): la ruedita del mouse cambia de a uno la
  escala de píxel. Se puede alejar hasta ver el doble de alto que el objetivo del
  render y acercar un paso. Los trackpads mandan deltas chicos: se acumulan hasta un
  paso. Pedido de Fer para ver la ciudad de más lejos.
- **Lo que acompaña al zoom** (`BaseScene.update`): la cámara de sombra y la niebla
  crecen con lo que se ve, y la lluvia agranda su área manteniendo la densidad de gotas.

### Ajustes después de la revisión

- **Colores índice exactos:** el reemplazo solo acepta los niveles 0xFF y 0x80. Con un
  umbral amplio, `--teal` se leía como el índice del pantalón y teñía gorras, paraguas
  y palomas. Hay un espejo en TypeScript (`swapSlotForLinear`) testeado contra todos los
  tokens de `global.css`.
- **Semáforos que dejan terminar de cruzar:** el rojo de la avenida dura 17,5 s. Un
  auto de la transversal solo arranca si llega a salir de la avenida antes de su verde
  (según su velocidad y la lluvia), y un peatón solo baja a la calzada si le alcanza el
  tiempo. Un test verifica que con verde en la avenida no quede nadie en las calzadas.
- **Postal en ventanas angostas:** si el detalle no entra al lado del título, baja a un
  segundo renglón.
- **Foco en el modo foto:** al entrar va a "Sacar postal", en la vista previa a
  "Descargar" (la barra queda inerte) y al salir vuelve al botón "Foto".
- **Sombra de las palmeras con viento:** la pasada de sombra usa un material de
  profundidad con el mismo corrimiento.

### Pedidos de Fer después de probar la ciudad

- **Plaza:** las letras BA pasan al sur del Obelisco (con el mástil detrás, más lejos
  de la cámara, para que no las tape) y el carrito de choripán al norte, junto al spawn.
  La pareja de tango y la bandada de la plaza se corrieron para no pisarse.
- **Pasos:** el ruido corto sonaba a disparo; ahora es un golpe grave y apagado con un
  roce suave, a la mitad de volumen.
- **Canteros:** el cantero de las palmeras del medio es pasto con flores y se puede
  pisar; solo bloquean los troncos.
- **Vista previa del personaje:** Brave mete ruido de un par de niveles al leer un
  canvas (anti fingerprinting) y la comparación exacta dejaba píxeles de colores índice.
  El reemplazo acepta 12 niveles de diferencia por canal.
- **Correr:** Shift, o el joystick llevado hasta el borde, multiplica la velocidad por 1,8.
- **El mundo se apura con el reloj:** con x60 la ciudad va a 3×, con x720 a 6×, y mover
  la hora de golpe hace un avance rápido de un segundo por hora saltada (hasta tres).
  El jugador y la cámara no se aceleran. La calle se simula en pasos de 1/20 s.
- **Corte de paredes** (`world/cutaway.ts`, puro con tests): reemplaza al círculo tramado.
  Rayos desde los pies, el pecho y la cabeza del jugador hacia la cámara encuentran los
  edificios que lo tapan; esos bajan hasta un zócalo de 0,9 u (y suben de nuevo al
  salir), junto con lo que hay en su techo y los carteles de su fachada. Las fachadas
  son de doble cara para ver el interior de las paredes cortadas. Hasta 12 a la vez,
  los más cercanos primero.
- **Marcas:** Mi Lavadero sobre azul oscuro, TocApp en su violeta, Blue Hour en un
  edificio celeste, la palta de pip con joystick y racha. Colores de marca documentados
  como excepción a la paleta. La primera versión dibujada a mano no le gustó a Fer: ver
  "Interior de los cortes y logos reales".
- **Lugares nuevos:** la joyería de Melisa Guevara (joyería sustentable) y la
  ferretería de DistriDonto (logo "Donto" manuscrito), en la fila oeste. Textos de
  contenido todavía placeholder.
- **CV en el Obelisco:** el Respeto queda como progreso de exploración; el botón
  "Descargar CV" está en la ficha del Obelisco.
- **Mural de Messi:** homenaje en pixel art al de la 9 de Julio, en la medianera del
  cruce A en lugar del mural de Vice Aires. Sin logos ni firma.

### Interior de los cortes y logos reales

- **Lo que no le gustó a Fer:** el corte dejaba un hueco oscuro (el piso debajo de los
  edificios era `line` y las caras de adentro mostraban la fachada del revés, en sombra),
  y los logos y el mural dibujados a mano "parecían de un nenito". Solo Reclee quedó bien.
- **Interior:** el tile de piso bajo los edificios es de tablas y solo se ve al cortar.
  En el shader del corte, la cara de adentro de las paredes es empapelado crema con
  zócalo naranja, y los últimos 3 px de la pared cortada son un canto oscuro que simula
  el espesor. Piso y paredes de adentro tienen luz propia (`INTERIOR_LIGHT`): la sombra
  del sol sale del edificio sin cortar y dejaba el cuarto siempre en sombra.
- **Carteles anclados:** lo que se corta con un edificio (carteles, techo, mural) se
  corta entero según su origen, con margen de medio ancho girado. Antes se comparaba
  cada píxel y un cartel ancho quedaba partido por el edificio de al lado (se veía
  "BLUE H" en las capturas de Fer).
- **Logos y mural desde las imágenes reales** (`scripts/pixel-art.mjs`, `pnpm pixel-art`):
  las imágenes que pasó Fer están en `art-src/` y se convierten a
  `city/pixel-art.generated.ts`, que `city/pixel-art.ts` pinta en runtime.
  - Logos e ilustraciones: 8×8 muestras por píxel, cada una al color de referencia más
    cercano en OKLab; gana el que más aparece, y los trazos finos entran con una fracción
    mínima (`thin`). "DISTRIBUIDORA" va con la fuente pixel: convertida no se leía.
  - Mural: mediana 3×3, k-means en OKLab (tono con peso doble) llevado a tokens y
    mezclas de dos tokens, y tramado Bayer suave (0,3) para que el cielo no quede en bandas.
  - Colores permitidos: tokens, mezclas de dos tokens y `BRAND_COLORS`; lo verifica
    `pixel-art.test.ts`.
  - La foto del mural no se versiona (`.gitignore`): si falta una imagen, el script
    conserva lo generado antes.
  - Si Fer trae una versión ya dibujada en pixel art, va en `art-src/` con mode "flat" y
    el tamaño nativo.
- **pip:** la palta con el joystick y la racha es un solo sprite en la esquina de la
  terraza que da a la avenida; más adentro la tapa el edificio de 5 pisos de al lado.
- **Pendiente:** la joyería sigue con un cartel propio porque no hay logo de Melisa Guevara.

### Sonido por zonas

- **Tres capas sintetizadas** (`audio/synth.ts`): rumor de tránsito con autos que
  pasan, olas que rompen dos veces por loop y grillos en ráfagas. Suenan siempre y solo
  cambia el volumen; el ambiente general (con los pájaros) quedó bajo.
- **Cuánto de cada una** (`city/ambience.ts`, puro con tests): el tránsito según la
  distancia al borde de las calzadas de la 9 de Julio, las olas según la distancia a la
  orilla norte y oeste, y los grillos con la noche, callados por la lluvia. Game.tsx
  se lo pasa a `GameAudio.setAmbience` en cada frame, que solo toca el volumen si
  cambió algo audible.

### Autos que suenan y tránsito según la hora

- **Lo que pidió Fer:** se oía "más que nada un viento o el mar", faltaban autos y
  bocinas, y de noche tendría que haber menos tránsito y menos ruido.
- **Por qué sonaba a viento:** el loop de tránsito y el ambiente general eran casi
  todo ruido marrón. Ahora el loop de tránsito son motores lejanos (dientes de sierra
  graves que suben y bajan) con roce de ruedas, y el ambiente general tiene el ruido
  grave y las olas muy bajos.
- **Densidad por hora** (`city/street-rhythm.ts`, `trafficDensity`): 0,25 de madrugada,
  1 en las horas pico de las 9 y las 18, 0,85 al mediodía. Cada vehículo tiene un
  `rank` (reparto áureo dentro de su circuito) y circula mientras `rank < density`.
  Sale o vuelve a circular solo a más de 48 u del jugador, así nunca desaparece a la
  vista. Vuelve solo con 10 u libres adelante y atrás y sin pisar a nadie del otro
  grupo. Afuera de circulación no se dibuja y su caja se va lejos. El de adelante se
  busca por distancia, porque con vehículos que entran y salen el orden del arreglo no
  alcanza. El rumor de fondo también baja con la densidad, hasta un 30%.
- **Sonidos de la calle** (`StreetSounds`, puro con tests):
  - Cada vehículo que entra a 13 u del jugador (desde la vereda, los tres carriles de
    esa mano) y va a más de 3 u/s suena una vez
    (motor con Doppler; colectivo más grave). El volumen y el paneo salen del punto
    más cercano de su recorrido: con la distancia al entrar al radio sonaba casi mudo.
  - La bocina de quien queda frenado por alguien se oye según la distancia (antes
    sonaba igual desde cualquier punto del mapa).
  - Bocinazos sueltos de un vehículo cercano cada 10 a 30 s, espaciados por la
    densidad: de madrugada casi no hay. Tres timbres: bocina, "pi-pi" y la grave del
    colectivo.
  - `GameAudio.playStreet` los reproduce con volumen y paneo por instancia (Howler).
- **Gente según la hora** (`crowdDensity`, pedido de Fer): 0,15 a las 3, toda de
  mediodía a las 19. Los peatones aparecen y se van con la misma lógica que los
  vehículos (rank, a más de 45 u del jugador, con lugar libre), nunca sobre una
  calzada: si no, uno quedaría parado en la calle para siempre. Se ocultan con su
  tabla, su paraguas y sus perros. En las paradas llega gente más espaciada y la cola
  es más corta (mínimo uno). Los bañistas están de 8 a 20; el pescador, el parrillero,
  Tito y la pareja de tango no dependen de esto.

### Teléfono, viajes, figuritas, repartidores, cielo y pantalla de carga

El paquete que eligió Fer de la lista de ideas (2026-09-12), hecho de punta a punta.

- **Teléfono** (`hud/Phone.tsx`, tecla T): abajo a la derecha, cerrado asoma la barra de
  estado; al abrirlo sube entero y al cerrarlo baja (transform a saltos). Con un mensaje,
  una figurita o la llamada se levanta un poco para mostrarlo (pedido de Fer). Abierto, el
  resto del HUD queda `inert`. Apps: Proyectos (ficha o marcar en el mapa), Mensajes de
  Tito, Contactos (links de la cabina y CV), Mapa, Cámara y Galería (las postales de la
  visita; el store libera las viejas), Clima y hora, Radio (la radio se usa desde acá; N
  sigue cambiando de emisora), Figuritas y Viajes. En pantalla táctil cerrado no asoma
  (taparía el botón E); se abre con el botón "Teléfono".
- **Mensajes de Tito** (`hud/phone/mensajes.ts`, puro con tests): los de bienvenida llegan
  de a uno cada 45 s desde los 10 s; los que desbloquea el progreso (primer lugar, mitad,
  todos, figuritas, postal), a los pocos segundos. Se guardan una sola vez por id. Nada de
  recomendaciones inventadas: son mensajes del juego.
- **Llamada del CV:** la primera vez que se llega caminando al Obelisco, Tito llama (suena
  el timbre hasta atender o cortar); atender abre el teléfono con "Descargar CV".
- **Colectivo y subte** (`city/transit.ts`, puro con tests): las cuatro paradas llevan el
  nombre del lugar cercano; tres bocas de subte (Obelisco dentro del paseo de la plaza,
  Costanera en la arena, Independencia en la vereda oeste al fondo). Parado al lado, E abre
  el viaje; la transición tapa la pantalla con el colectivo o el subte cruzando y el
  jugador cambia de lugar a la mitad. Fer marcó que una boca quedaba en medio de la
  avenida: los tests verifican que ni paradas ni figuritas queden sobre calzada o senda,
  ni corten recorridos de peatones.
- **Recorrido rápido** (`hud/TourCard.tsx`): desde el colectivo o la app Viajes, el
  jugador aparece en cada lugar (orden de las fichas) con una tarjeta que pasa sola cada
  7 s; se puede entrar, pausar o salir.
- **Álbum de figuritas** (`city/stickers.ts`): 12, una por tecnología con la que está
  hecho Vice Aires (Astro, React, TypeScript, three.js…). Se juntan pasando por encima y
  se guardan. Primero flotaban como cartas grandes de frente; a Fer le parecieron feas y
  cargaban la pantalla, así que ahora son cartitas de 8×7 px tiradas en el piso
  (`stickers-view.ts`): un plano horizontal que gira con la cámara, estirado 1/sin(35°) en
  profundidad para que cada píxel del dibujo sea uno de pantalla. El dibujo ya viene
  achatado y torcido (hacia un lado u otro según la figurita), con un brillo de un píxel y
  algo de luz propia para encontrarlas de noche. En el piso las tapa cualquier cosa alta entre
  ellas y la cámara: la vereda este entera queda detrás de sus edificios con el giro inicial,
  así que esas pasaron al bulevar, y un test tira un rayo desde cada figurita hacia la cámara
  inicial contra las cajas de los edificios.
- **Repartidores** (`VehicleKind` `moto` y `bici`): con mochila cuadrada roja sin marca.
  Motos en los carriles de autos de la avenida, bicis en las transversales; su densidad
  por hora es al revés que el tránsito (más de noche). Detalles del tránsito:
  - Quien arranca encimado sobre la avenida espera fuera de circulación.
  - Al volver busca lugar avanzando por su circuito, lejos del jugador y fuera de la avenida.
  - Para decidir si cruza, un vehículo usa la velocidad del más lento que tiene adelante:
    detrás de una bici no llega a salir antes del verde de la avenida.
- **Colectivos:** puertas solo del lado derecho (se maneja por la derecha), el del cordón.
- **Cielo:**
  - Sombras de nubes en el piso de día, tramadas y a saltos, más con lluvia.
  - Un avión cada 45 a 85 s que cruza alto cerca del jugador rumbo a Aeroparque, con su
    sombra y luces que titilan.
  - Detrás del canvas, estrellas y luna de noche y nubes que se corren de día
    (`world/sky-layer.ts`); se ven donde se ve el cielo.
- **Sonidos nuevos:** timbre del teléfono, notificación, figurita, viaje en colectivo y en
  subte, moto, timbre de la bici al pasar, ladridos cerca de los perros, la puerta del
  colectivo en la parada, el avión y una capa de murmullo en la plaza según la gente.
- **Detalles:** cartel de neón "KIOSCO 24 HS" frente a la plaza.
- **Pantalla de carga:** horizonte en pixel art con el Obelisco y palmeras, un colectivo que
  cruza y consejos que rotan.

### Radio con emisoras reales

- **Pedido de Fer:** "un par de emisoras" reales. Tecla N o el botón "Radio": apagada →
  La 100 99.9 → Aspen 102.3 → Metro 95.1 → Rock & Pop 95.9 → Nacional Rock 93.7 →
  apagada (`audio/radio-stations.ts`). Nunca arranca sola y no se guarda la emisora.
- **Cómo suena:** un `<audio>` nativo toma el stream en vivo directo de los servidores de
  cada emisora (Howler carga los efectos enteros y no sirve para un stream). Nada se
  descarga ni se aloja: es como abrir el reproductor de la emisora. Todas por HTTPS
  (verificado con curl el 2026-09-12). Mientras suena, el ambiente y la calle bajan a
  0,45; el botón de sonido también la silencia.
- **Si un link se cae:** una vez por sintonía se pide el actual a Radio Browser
  (`radio-browser.info`, directorio libre con CORS abierto) por el uuid de la emisora; si
  tampoco anda, el botón dice "sin señal".
- **Ojo:** las emisoras comerciales no dan permiso explícito para usar su stream en otro
  sitio. Para un portfolio personal, sin publicidad y con el nombre de la emisora a la
  vista, el riesgo es bajo, pero es decisión de Fer antes de publicar. Radio Nacional es
  la opción pública si hay que achicar.

### DNI de Vice Aires y modo liviano

Pedido de Fer (2026-09-12): que cada visitante ponga su nombre y su sexo y eso arme un
avatar único, con un DNI. El tablero de visitantes en la playa queda para cuando haya base
de datos; el clima real, por ahora no.

- **Avatar por nombre** (`state/vecino.ts`, puro con tests): FNV-1a del nombre en minúsculas
  y sin espacios de más, más el sexo, siembra un Mulberry32 que sortea peinado, gorro,
  anteojos, barba, pestañas, contextura, lo de abajo y los cuatro colores. "Ferchoo" y
  "ferchoo" dan lo mismo; otra letra, otra persona (más de un millón de combinaciones para
  hombre). Mujer: pestañas siempre, sin barba, más pelo largo y pollera. Hombre: sin pollera
  ni pestañas, a veces barba o bigote. Solo esas dos opciones (Fer sacó "Sorpresa", que
  mezclaba todo). Remera y pantalón nunca del
  mismo color.
- **Estilos nuevos del sprite:** anteojos (lentes o de sol), barba o bigote (la piel de la
  cara pasa a pelo en la grilla de la cabeza, con la boca libre) y pestañas (un píxel en la
  esquina del ojo). Son opcionales en `CharacterStyle`: los NPCs y personajes fijos siguen
  igual y comparten hoja. También se eligen en el selector.
- **Bienvenida** (`hud/DniDialog.tsx`): se abre sola al terminar de cargar si no hay DNI ni
  se eligió entrar sin él. El avatar de la vista previa cambia con cada letra. Nombres de 2 a
  18 caracteres que la fuente pixel sabe dibujar (letras con tilde y Ñ sí, emojis no). Se
  guarda en `vice-aires:vecino`, solo en el navegador. Tito saluda con el nombre.
- **El carnet** (`hud/dni-art.ts`): 176×112 píxeles con la fuente pixel: foto de cuerpo
  entero, nombre, sexo, número de vecino de ocho cifras, barrio de Vice Aires, fecha, firma
  trazada desde el nombre y una línea tipo documento (`IDVAR<…<<NOMBRE<<<`, se agregó `<` a
  la fuente). Es un documento del juego: no copia el diseño ni los escudos del DNI real. Se
  descarga como PNG agrandado ×6 y, donde el navegador deja, se comparte con la Web Share
  API. Vive también en la app DNI del teléfono y el selector tiene "Armarlo con tu nombre".
- **Modo liviano** (botón "Liviano" arriba a la izquierda): sin sombras, sin nubes en el piso
  ni en el cielo, la mitad de la gente, autos y repartidores, y un tercio de las gotas. Si
  nadie lo eligió y el juego va a menos de 40 cuadros por segundo dos ventanas seguidas de
  3 s (medido con el reloj real, después de 6 s de arranque, sin contar pausas), se prende
  solo y avisa en el teléfono. Prendido solo no se guarda; elegido a mano sí
  (`vice-aires:liviano`). `checkRenderRules` no marca las sombras apagadas en liviano.
- **Más rápido para todos:** `RenderPixelatedPass` dibujaba la escena dos veces por cuadro
  (color y normales) aunque los contornos estén apagados, y el shader solo lee las normales
  con contornos. `LeanPixelatedPass` saltea esa pasada cuando los dos están en 0; con
  contornos (panel de debug) o si three cambia sus campos internos, hace lo de siempre.
- **Verificación en el panel de Claude:** las capturas del panel muestran los canvas
  desactualizados; para ver imágenes se suben desde la página a un servidor local del
  scratchpad (`upload-server.mjs`) y se abren como PNG.

### Faroles y faros que iluminan

Pedido de Fer (2026-09-13): las luces se veían en el piso pero no iluminaban al que se
paraba encima.

- **Luz de mentira en el shader** (`city/street-lights.ts`, niveles y cercanía con tests):
  no son luces de three (serían decenas y las reglas de render piden solo sol y relleno).
  Cada material suma `diffuse × ámbar × escalón` antes de `opaque_fragment`, con los 24
  faroles y los 12 faros más cercanos a la cámara como uniforms compartidos. Los faroles se
  eligen de nuevo cuando la cámara se corre 2 u; los faros, en cada cuadro.
- **En escalones:** tres niveles más apagado, como el pixel art; nada de degradé. Un farol
  llega a 3,2 u de su lámpara (1,3 u hacia -z del poste, como su círculo del piso) y hasta
  9 u de alto; el faro sale de la trompa, se abre a lo largo de 7 u y solo ilumina hasta 2 u
  de alto. La bici no tiene faro. Se prende con la noche, igual que los círculos y los haces.
- **Quién recibe:** los sprites de personajes (jugador, peatones, perros, paraguas, gente de
  las paradas, Tito y compañía) y los autos toman la luz en un solo punto, su origen: todo
  el personaje o el auto queda en el mismo escalón, sin cortarse al medio. Las fachadas y el
  mobiliario la toman por píxel: una pared junto a un farol muestra su círculo de luz.
- El piso sigue con sus círculos y haces tramados de siempre.
- **En modo rendimiento no ilumina** (`StreetLights.setEnabled`): pedido de Fer.

### Pedidos de Fer después de probar el DNI y las luces (2026-09-13)

- **"Modo rendimiento"** es el nombre que se ve (antes "Liviano"); en el código sigue siendo
  `liviano`. Además de sombras, nubes y la mitad de la calle, apaga la luz de los faroles.
- **Corte de edificios:** primero lo pidió sin animación y después con animación pero corta.
  Queda con ease-out (`CUT_EASE`): llega al 96% en 0,15 s; la lineal de antes tardaba casi un
  segundo en los edificios altos. Se mantiene la demora de 0,3 s antes de volver a subir, así
  no parpadea en los bordes.
- **Grillos cada tanto:** Fer quería menos cantidad, no menos volumen ("no estamos en el
  campo"). La capa ya no es un loop: suena una ráfaga de 3 s cada 14 a 34 s, de noche. El
  volumen quedó en 0,07 (antes 0,18), que a Fer le pareció bien.
- **Vehículos con conductor:** el descapotable, que se ve por dentro, lleva a alguien
  manejando del lado izquierdo (camisa celeste, anteojos de sol, brazos al volante).
- **Moto y bici rehechas** porque no se entendían: ruedas redondas separadas (la moto con
  llanta, la bici con rayos y hueca), cuerpo y tanque de la moto con carenado y faro, cuadro
  de la bici hueco, manubrio, y el repartidor con piernas, torso con franja reflectiva,
  brazos al manubrio, casco con visera o gorra, y la mochila cuadrada roja. Los materiales de
  los vehículos usan `alphaTest`: lo que una cara no pinta queda hueco.
- **HUD:** la ayuda de teclas va arriba de todo (cómo caminar, correr y entrar) con un
  desplegable "Teclas" que lista todas. Con teclado y mouse no hay botones de mapa, personaje,
  foto ni teléfono (sobran, están las teclas); sonido y modo rendimiento van dentro del
  desplegable. En pantallas táctiles, sin teclado, siguen los botones y no hay ayuda de
  teclas. "Sin teclado" (`sinTeclado` en `TouchControls.tsx`) es puntero táctil principal, o
  táctil y más angosto que 1024 px: en el celular de Fer, que se anunciaba con puntero fino,
  seguía apareciendo "WASD". Los consejos de la pantalla de carga tienen su versión sin teclas.
- **Publicado en `main`** (2026-09-13, pedido de Fer para verlo en el teléfono): la rama
  `vice-aires` pasó a `main` por avance rápido y se subió; Vercel lo publica. Radios y
  textos del perfil siguen como están (placeholders) hasta que Fer los defina.

### Modo Martín: código secreto y armas (2026-12-16)

Martín, un entrevistador que probó Vice Aires, preguntó si se le podía pegar a los NPC.
Fer quiso que no se pueda de entrada: hay que canjear un código.

- **App Códigos del teléfono** (`hud/phone/CodigosApp.tsx`): con `Martín` (sin importar
  tildes, mayúsculas ni espacios; `city/weapons.ts`) se desbloquea y prende el Modo Martín.
  El código queda guardado (`vice-aires:codigos`, validado al leer); el modo arranca apagado
  en cada visita y se prende o apaga desde la app. Sin el modo, Espacio no hace nada.
- **Con el modo:** la ciudad teñida de rojo (un velo `mix-blend-multiply` entre el canvas y el
  HUD con la mezcla de rosa y naranja, más una viñeta; no toca los píxeles del juego), un cartel
  arriba con el arma y las bajas, y un sonido grave al prenderlo. Tito manda un mensaje al
  canjear y otro con la primera baja.
- **Armas** (`WEAPONS`): puño (sienta a la gente, que se levanta y corre), pistola, AK (tira
  mientras se mantiene Espacio o el botón) y bazuca (un cohete que explota contra paredes,
  autos o gente, radio 3,2 u). Espacio tira; 1 a 4 o Q cambian el arma. En el celular, el botón
  Tirar (solo con el modo) y el cartel de arriba cambia de arma.
- **Estilo dibujito, sin sangre:** el que recibe un tiro cae sentado mareado 1,1 s y se va en una
  nube de humo (`Pedestrians.kill`); vuelve gente nueva cuando el jugador se aleja. Los de
  alrededor de cada tiro salen corriendo. Los autos que vuela la bazuca (`Traffic.destroy`)
  vuelven a entrar lejos del jugador. Tito y la gente quieta solo se sientan y se quejan.
- **Efectos** (`city/weapon-view.ts`): el arma en la mano mientras tira (de costado), la bala
  como una línea de un píxel, fogonazo, cohete, explosión de cuatro cuadros y humo.
- **Hoja de personajes:** dos columnas nuevas para todos los estilos, `PUNCH_COLUMN` (brazo
  estirado) y `HURT_COLUMN` (sentado en el piso con estrellitas).

- **Apuntar con el mouse** (pedido de Fer: tirar recto era tosco): el clic tira o pega hacia
  la mira (mantenido, con la AK) y Espacio también apunta al mouse si está sobre el juego.
  `IsoCamera.pointAt` lleva el mouse al plano a 1,2 u de alto (el pecho de la gente), así
  hacer clic sobre alguien es apuntarle. El jugador se da vuelta hacia la mira. El cursor es una
  mira de píxeles. Sin mouse (celular), el tiro busca solo al más cercano dentro de unos 25°
  hacia donde mira.
- **Cartel del modo:** el arma en uso grande (salta al cambiar), las cuatro siluetas en píxeles
  con su tecla (en el celular son botones) y un contador de bajas grande que salta con cada una.
  La app Códigos tiene su llave en ámbar (antes el ícono se perdía sobre el fondo oscuro).

### Celular acostado (2026-12-16)

Fer pidió que en el teléfono ande bien y se juegue en horizontal.

- **Aviso de girar** (`hud/RotatePrompt.tsx`): sin teclado y con el celular parado, tapa el
  juego con "Girá el teléfono". Al tocar "Jugar igual" o "Pantalla completa" se pide pantalla
  completa y se traba apaisado (`pedirHorizontal`): anda en Android; en iPhone Safari no deja
  y queda el aviso.
- **HUD apaisado:** variante `bajo` (alto de pantalla hasta 500 px, en `global.css`): Respeto y
  reloj chicos, sin la frase de Respeto, y el cartel de "E" abajo entre el joystick y los
  botones. En el celular los botones van en un Menú y Teléfono queda a mano al lado.

### Verificación

- Panel de debug: siempre en dev, en producción con `?debug`. "Verificar píxeles"
  lee el framebuffer y cuenta bloques k×k uniformes (tiene que dar 100%).
- Con el panel activo, `window.__viceAires` expone `engine`, `test` (la escena
  activa: la ciudad, o la escena de prueba con `?escena=prueba`), `store` y
  `verifyPixels()` para inspección.
- Las verificaciones de los Hitos 0 a 2 corren sobre `?escena=prueba`.

## Hitos

- **Hito 0 — Prueba de estilo:** escena mínima con el pipeline de render completo.
  ✅ Cerrado el 2026-09-11.
- **Hito 1 — Movimiento:** personaje, caminata 4 direcciones, cámara, colisiones.
  ✅ Cerrado el 2026-09-11.
- **Hito 2 — Zonas:** marcadores, proximidad, prompt, overlay con contenido real.
  ✅ Cerrado el 2026-09-11 (con textos placeholder).
- **Hito 3 — La ciudad:** Obelisco, avenida, locales, colectivos en loop.
  ✅ Cerrado el 2026-09-11.
- **Hito 4 — HUD:** minimapa, respeto, selector de personaje con palette swap.
  ✅ Cerrado el 2026-09-11.
- **Hito 5 — Pulido:** audio, transiciones, pantalla de carga, mobile.
  ✅ Cerrado el 2026-09-11.

- **Tanda "la ciudad completa"** (pedido de Fer después del Hito 5): plaza del
  Obelisco como la real, calle viva, personaje y NPCs, animales y secretos, costanera,
  techos y mural, lluvia y viento, modo foto y sonido por zonas. ✅ 2026-09-11. Queda
  para después el detalle propio de cada lugar.

No avanzar a un hito sin cerrar el anterior.

## Cómo trabajamos

1. Antes de implementar cada paso, proponer la spec con criterios de aceptación
   explícitos y esperar aprobación.
2. Implementar contra la spec.
3. Revisarla buscando activamente qué puede romperse.
4. Verificar contra los criterios originales, no contra la impresión de que
   funciona.

No se pushea nada sin pedido explícito.

## Contenido real y versión lectura (2026-11-18)

- **Textos:** salen del doc "LinkedIn y CV" de Fer. Posicionamiento: AI Product Engineer con
  base full stack; CTO solo en la experiencia de Reclee, nunca en titulares.
- **Proyectos:** Reclee, MI Lavadero, Odex Motor (destacados), pip, Blue Hour y Club de
  Sospechosos. Fuera: TocApp, Melisa Guevara y DistriDonto como proyecto (DistriDonto queda
  dentro del freelance). En el juego la marquesina pasó a Odex Motor y la joyería al Club
  de Sospechosos (ubicación `club`), con carteles nuevos dibujados por código.
- **Experiencia:** un archivo por cargo (`reclee-cto`, `reclee-fullstack`, `reclee-frontend`,
  `freelance`) con `logros`. La versión lectura los agrupa por empresa.
- **Bilingüe:** todo el contenido está en español; los campos `en` de proyectos y experiencia
  y `src/content/sitio.json` (textos de la home por idioma) alimentan `/en/`. El juego es
  solo en español.
- **Versión lectura:** `src/components/lectura/` implementa el diseño "Vice Aires Claro"
  (oscuro por defecto, claro con el botón y guardado en `localStorage`). Estilos en
  `src/styles/lectura.css` con tokens `--l-*` para no pisar los del juego. Se suma una
  sección "Cómo trabajo" que el diseño no tenía.
- **Imágenes:** en webp. Las capturas de proyectos están en `src/content/proyectos/capturas/`
  (campo `imagen` del frontmatter) y la foto en `src/content/capturas/` (`foto` en
  `sitio.json`); Astro las sirve en AVIF con respaldo WebP en varios anchos. Las tomas del
  juego (viñetas de la portada, franjas y la captura de Vice Aires) están en
  `src/assets/vice-aires/` como webp sin pérdida y se sirven tal cual, sin recomprimir,
  porque recomprimir el pixel art lo empasta. Se sacaron en hora dorada, sin HUD y con el
  modo rendimiento apagado, con Edge headless manejado por CDP usando `window.__viceAires`
  (solo existe en dev o con `?debug`).
- **Íconos:** logos de Simple Icons (CC0) en Tecnologías y en el álbum de figuritas; los
  conceptos sin marca (LLMs, tool calling, embeddings, OAuth) usan un ícono de línea propio.
- **Textos (2026-11-19):** sin "Claude Code" (se dice "agentes de código"), sin "sin dejar de
  programar" y busca trabajo remoto o presencial. El botón "Jugar el portfolio" va directo
  al juego.
