import * as THREE from 'three';
import type { Palette } from '@/game/core/palette';
import { canvasTexture, paintCanvas, type Painter } from '@/game/core/texture';
import { INTERIOR_LIGHT } from '../cutaway';
import { fadeEdgeWeights } from '../edge-fade';
import { EDGE_FADE, MEDIAN_HALF, PLAZA, PLAZA_DEFORM_X, TILE } from './layout';
import type { TileGrid } from './tilemap';

/*
 * El piso de toda la ciudad es un único plano. El shader lee en qué tile cae cada
 * fragmento (textura de datos con un byte por celda) y muestrea ese tile del atlas
 * con la posición dentro de la celda. Como la coordenada local nunca sale de
 * [0, 1), un tile no puede sangrar en el vecino, algo inevitable con un atlas y UVs
 * por vértice en escorzo.
 *
 * Frente a la Plaza de la República el piso se deforma píxel a píxel: dentro de la
 * isla se lee su propia grilla y afuera se lee la avenida recta corrida hacia el
 * centro (misma lógica que `worldTileAt` en tilemap.ts). El corrimiento no escala:
 * los texels siguen midiendo lo mismo.
 */

const TILE_PX = 16;
const ATLAS_COLS = 8;
const ATLAS_ROWS = 3;
/** Unidades del borde exterior del mapa en las que el agua se desvanece. */
const WATER_FADE = 18;

type TilePainter = (d: (x: number, y: number, color: string) => void, r: (x: number, y: number, w: number, h: number, color: string) => void, p: Palette) => void;

const water =
  (shift: number): TilePainter =>
  (d, r, p) => {
    r(0, 0, 16, 16, p.sky);
    for (const [x, y, w] of [
      [1, 3, 5],
      [9, 7, 5],
      [3, 11, 4],
      [11, 14, 4],
    ] as const) {
      r((x + shift) % 16, y, w, 1, p.teal);
    }
    d((6 + shift * 3) % 16, 5, p.cream);
    d((13 + shift * 5) % 16, 10, p.cream);
    d((2 + shift * 7) % 16, 14, p.amber);
  };

const asphalt: TilePainter = (d, r, p) => {
  r(0, 0, 16, 16, p.line);
  for (const [x, y] of [
    [2, 3],
    [11, 2],
    [6, 9],
    [13, 12],
    [3, 14],
  ] as const) {
    d(x, y, p.panel);
  }
  d(9, 6, p.violet);
};

const lawn: TilePainter = (d, r, p) => {
  r(0, 0, 16, 16, p.teal);
  for (const [x, y] of [
    [2, 2],
    [9, 1],
    [5, 6],
    [13, 5],
    [1, 10],
    [8, 11],
    [12, 14],
    [4, 14],
  ] as const) {
    d(x, y, p.sky);
    d(x + 1, y + 1, p.line);
  }
};

const PAINTERS: Partial<Record<number, TilePainter>> = {
  [TILE.WATER]: water(0),
  [TILE.WATER_2]: water(2),
  [TILE.WATER_3]: water(4),
  [TILE.SAND]: (d, r, p) => {
    r(0, 0, 16, 16, p.sand);
    for (const [x, y] of [
      [3, 2],
      [12, 5],
      [7, 10],
      [1, 13],
      [14, 14],
    ] as const) {
      d(x, y, p.peach);
    }
    d(9, 3, p.cream);
  },
  [TILE.WET_SAND]: (d, r, p) => {
    r(0, 0, 16, 16, p.peach);
    r(0, 0, 16, 2, p.cream);
    r(3, 2, 6, 1, p.cream);
    d(12, 8, p.sand);
    d(5, 12, p.sand);
  },
  [TILE.PROMENADE]: (_d, r, p) => {
    r(0, 0, 16, 16, p.cream);
    r(0, 0, 16, 1, p.peach);
    r(0, 8, 16, 1, p.peach);
    r(0, 0, 1, 8, p.peach);
    r(8, 8, 1, 8, p.peach);
  },
  // Baldosa "vainilla" porteña: cuatro panes con puntos.
  [TILE.SIDEWALK]: (d, r, p) => {
    r(0, 0, 16, 16, p.sand);
    r(0, 0, 16, 1, p.peach);
    r(0, 0, 1, 16, p.peach);
    r(0, 8, 16, 1, p.peach);
    r(8, 0, 1, 16, p.peach);
    for (const ox of [0, 8]) {
      for (const oy of [0, 8]) {
        for (const [x, y] of [
          [3, 3],
          [5, 3],
          [3, 5],
          [5, 5],
        ] as const) {
          d(ox + x, oy + y, p.peach);
        }
      }
    }
  },
  [TILE.ASPHALT]: asphalt,
  [TILE.STREET]: (d, r, p) => {
    asphalt(d, r, p);
    d(4, 5, p.night);
    d(12, 9, p.night);
  },
  [TILE.DASH_Z]: (d, r, p) => {
    asphalt(d, r, p);
    r(7, 1, 2, 14, p.cream);
  },
  [TILE.CROSSWALK]: (d, r, p) => {
    asphalt(d, r, p);
    r(1, 0, 6, 16, p.cream);
    r(9, 0, 6, 16, p.cream);
  },
  // Rambla de madera: tablas a lo largo de z, de frente a quien camina por la costanera.
  [TILE.BOARDWALK]: (d, r, p) => {
    r(0, 0, 16, 16, p.amber);
    for (const x of [3, 7, 11, 15]) r(x, 0, 1, 16, p.orange);
    d(1, 5, p.orange);
    d(9, 12, p.orange);
    d(13, 3, p.cream);
  },
  [TILE.CROSSWALK_X]: (d, r, p) => {
    asphalt(d, r, p);
    r(0, 1, 16, 6, p.cream);
    r(0, 9, 16, 6, p.cream);
  },
  [TILE.STOP_LINE]: (d, r, p) => {
    asphalt(d, r, p);
    r(0, 5, 16, 6, p.cream);
  },
  // Carril del Metrobús: rojo porteño en clave de la paleta.
  [TILE.BUS_LANE]: (d, r, p) => {
    r(0, 0, 16, 16, p.coral);
    d(3, 4, p.pink);
    d(11, 11, p.pink);
    d(7, 14, p.peach);
  },
  [TILE.PLAZA]: (d, r, p) => {
    r(0, 0, 16, 16, p.peach);
    r(0, 0, 16, 1, p.sand);
    r(0, 0, 1, 16, p.sand);
    d(8, 8, p.cream);
  },
  [TILE.PAVER]: (_d, r, p) => {
    r(0, 0, 16, 16, p.cream);
    r(0, 0, 8, 8, p.sand);
    r(8, 8, 8, 8, p.sand);
  },
  // Cantero del medio: pasto con flores, se puede caminar (Fer no quería el piso oscuro).
  [TILE.PLANTER]: (d, r, p) => {
    lawn(d, r, p);
    for (const [x, y, c] of [
      [4, 3, p.amber],
      [11, 9, p.pink],
    ] as const) {
      d(x, y, c);
      d(x + 1, y, c);
    }
  },
  // Piso de tablas adentro de los edificios: solo se ve cuando uno se corta.
  [TILE.BUILDING]: (d, r, p) => {
    r(0, 0, 16, 16, p.peach);
    r(0, 7, 16, 1, p.orange);
    r(0, 15, 16, 1, p.orange);
    r(4, 0, 1, 7, p.orange);
    r(12, 8, 1, 7, p.orange);
    d(9, 3, p.sand);
    d(2, 11, p.sand);
  },
  [TILE.LAWN]: lawn,
  [TILE.FLOWERS]: (d, r, p) => {
    lawn(d, r, p);
    for (const [x, y, c] of [
      [3, 4, p.pink],
      [10, 3, p.amber],
      [6, 10, p.cream],
      [13, 11, p.pink],
    ] as const) {
      d(x, y, c);
      d(x + 1, y, c);
      d(x, y + 1, c);
    }
  },
  // Losas grandes de la explanada del Obelisco.
  [TILE.PLAZA_STONE]: (d, r, p) => {
    r(0, 0, 16, 16, p.sand);
    r(0, 0, 16, 1, p.peach);
    r(0, 0, 1, 16, p.peach);
    r(1, 1, 7, 1, p.cream);
    d(11, 9, p.peach);
  },
  [TILE.CURB]: (_d, r, p) => {
    r(0, 0, 16, 16, p.cream);
    r(0, 12, 16, 4, p.peach);
  },
};

function paintAtlas(p: Palette) {
  return paintCanvas(ATLAS_COLS * TILE_PX, ATLAS_ROWS * TILE_PX, (painter: Painter) => {
    for (const [id, paint] of Object.entries(PAINTERS)) {
      if (!paint) continue;
      const ox = (Number(id) % ATLAS_COLS) * TILE_PX;
      const oy = Math.floor(Number(id) / ATLAS_COLS) * TILE_PX;
      paint(
        (x, y, color) => painter.px(ox + x, oy + y, color),
        (x, y, w, h, color) => painter.rect(ox + x, oy + y, w, h, color),
        p,
      );
    }
  });
}

const GROUND_VERTEX = /* glsl */ `
varying vec2 vTileWorld;
`;

const GROUND_FRAGMENT = /* glsl */ `
uniform sampler2D uTileAtlas;
uniform sampler2D uTileIds;
uniform vec2 uGridOrigin;
uniform vec2 uGridSize;
uniform sampler2D uPlazaIds;
uniform vec2 uPlazaOrigin;
uniform vec2 uPlazaSize;
uniform vec4 uFadeEdges;
uniform float uWaterFrame;
uniform float uRain;
uniform float uRainTime;
uniform vec3 uPuddle;
uniform vec3 uPuddleLight;
uniform float uCloudTime;
uniform float uCloudAmount;
varying vec2 vTileWorld;

// Umbral de Bayer 4×4 para el fundido tramado.
float bayer4(vec2 texel) {
  int x = int(mod(texel.x, 4.0));
  int y = int(mod(texel.y, 4.0));
  const mat4 m = mat4(0.0, 12.0, 3.0, 15.0, 8.0, 4.0, 11.0, 7.0, 2.0, 14.0, 1.0, 13.0, 10.0, 6.0, 9.0, 5.0);
  return (m[x][y] + 0.5) / 16.0;
}

// Ruido de valor suave para las sombras de las nubes.
float cloudHash(vec2 c) {
  return fract(sin(dot(c, vec2(127.1, 311.7))) * 43758.5453);
}
float cloudNoise(vec2 uv) {
  vec2 i = floor(uv);
  vec2 f = fract(uv);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(cloudHash(i), cloudHash(i + vec2(1.0, 0.0)), u.x), mix(cloudHash(i + vec2(0.0, 1.0)), cloudHash(i + vec2(1.0, 1.0)), u.x), u.y);
}

float gridTile(sampler2D ids, vec2 cell, vec2 size, float outside) {
  if (any(lessThan(cell, vec2(0.0))) || any(greaterThanEqual(cell, size))) return outside;
  return floor(texture2D(ids, (cell + 0.5) / size).r * 255.0 + 0.5);
}
`;

const f = (n: number) => (Number.isInteger(n) ? `${n}.0` : `${n}`);

const TILE_LOOKUP = /* glsl */ `
vec2 lookupWorld = vTileWorld;
float plazaTile = -1.0;
float plazaT = (vTileWorld.y - ${f(PLAZA.cz)}) / ${f(PLAZA.halfLength)};
if (abs(plazaT) < 1.0 && vTileWorld.x > ${f(PLAZA_DEFORM_X[0])} && vTileWorld.x < ${f(PLAZA_DEFORM_X[1])}) {
  float plazaShift = ${f(PLAZA.spread)} * 0.5 * (1.0 + cos(3.14159265 * plazaT));
  float plazaDx = vTileWorld.x - ${f(PLAZA.centerX)};
  float islandHalf = ${f(MEDIAN_HALF)} + plazaShift;
  if (abs(plazaDx) < islandHalf) {
    plazaTile = islandHalf - abs(plazaDx) < ${f(PLAZA.curb)}
      ? ${f(TILE.CURB)}
      : gridTile(uPlazaIds, floor(vTileWorld - uPlazaOrigin), uPlazaSize, ${f(TILE.PLAZA_STONE)});
  } else {
    lookupWorld.x -= sign(plazaDx) * plazaShift;
  }
}
vec2 tileGrid = lookupWorld - uGridOrigin;
vec2 tileCell = floor(tileGrid);
vec2 tileLocal = tileGrid - tileCell;
float tileId = plazaTile >= 0.0 ? plazaTile : gridTile(uTileIds, tileCell, uGridSize, ${f(TILE.WATER)});

// Borde lejano del mapa (según hacia dónde mira la cámara): se desvanece contra el cielo.
vec2 fromMin = vTileWorld - uGridOrigin;
vec2 fromMax = uGridOrigin + uGridSize - vTileWorld;
float farEdge = 1e4;
if (uFadeEdges.x > 0.5) farEdge = min(farEdge, fromMin.x);
if (uFadeEdges.y > 0.5) farEdge = min(farEdge, fromMax.x);
if (uFadeEdges.z > 0.5) farEdge = min(farEdge, fromMin.y);
if (uFadeEdges.w > 0.5) farEdge = min(farEdge, fromMax.y);
float fadeWidth = tileId == ${f(TILE.WATER)} ? ${f(WATER_FADE)} : ${f(EDGE_FADE)};
if (farEdge < fadeWidth && farEdge / fadeWidth < bayer4(floor(vTileWorld * ${f(TILE_PX)}))) discard;

if (tileId == ${f(TILE.WATER)}) {
  tileId = uWaterFrame < 0.5 ? ${f(TILE.WATER)} : (uWaterFrame < 1.5 ? ${f(TILE.WATER_2)} : ${f(TILE.WATER_3)});
}
vec2 atlasCell = vec2(mod(tileId, ${f(ATLAS_COLS)}), floor(tileId / ${f(ATLAS_COLS)}));
vec2 tileTexel = min(floor(tileLocal * ${f(TILE_PX)}), vec2(${f(TILE_PX - 1)}));
vec2 atlasUv = vec2(
  (atlasCell.x * ${f(TILE_PX)} + tileTexel.x + 0.5) / ${f(ATLAS_COLS * TILE_PX)},
  1.0 - (atlasCell.y * ${f(TILE_PX)} + tileTexel.y + 0.5) / ${f(ATLAS_ROWS * TILE_PX)}
);
diffuseColor *= texture2D(uTileAtlas, atlasUv);

// Lluvia: calzadas y veredas se oscurecen y aparecen charcos que reflejan el cielo.
if (uRain > 0.01 && tileId != ${f(TILE.WATER)} && tileId != ${f(TILE.SAND)} && tileId != ${f(TILE.WET_SAND)} && tileId != ${f(TILE.LAWN)} && tileId != ${f(TILE.FLOWERS)} && tileId != ${f(TILE.BUILDING)}) {
  diffuseColor.rgb *= 1.0 - 0.22 * uRain;
  vec2 texel = floor(vTileWorld * ${f(TILE_PX)}) / ${f(TILE_PX)};
  vec2 block = floor(texel / 3.0);
  float seed = fract(sin(dot(block, vec2(12.9898, 78.233))) * 43758.5453);
  if (seed < 0.28) {
    vec2 center = (block + 0.5) * 3.0 + vec2(fract(seed * 17.0) - 0.5, fract(seed * 31.0) - 0.5);
    vec2 d = (texel - center) / vec2(0.9 + seed, 0.55 + seed * 0.8);
    float r = dot(d, d);
    if (r < uRain) {
      // Anillos de gotas tramados sobre el reflejo.
      float ring = fract(r * 6.0 - uRainTime * 1.5);
      diffuseColor.rgb = ring < 0.12 ? uPuddleLight : uPuddle;
    }
  }
}

// Piso adentro de los edificios: solo se ve al cortar uno, con la misma luz propia que sus paredes.
if (tileId == ${f(TILE.BUILDING)}) totalEmissiveRadiance += diffuseColor.rgb * ${f(INTERIOR_LIGHT)};

// Sombras de nubes: manchas grandes que cruzan la ciudad con el viento, tramadas de a píxel.
if (uCloudAmount > 0.01) {
  vec2 cloudTexel = floor(vTileWorld * ${f(TILE_PX)});
  vec2 cloudUv = cloudTexel / ${f(TILE_PX * 34)} + vec2(uCloudTime * 0.02, uCloudTime * 0.012);
  float cloud = cloudNoise(cloudUv) * 0.65 + cloudNoise(cloudUv * 2.3 + 7.0) * 0.35;
  float cover = smoothstep(0.52, 0.7, cloud) * uCloudAmount;
  if (cover > bayer4(cloudTexel)) diffuseColor.rgb *= 0.84;
}
`;

function idsTexture(grid: TileGrid) {
  const ids = new THREE.DataTexture(grid.tiles, grid.width, grid.depth, THREE.RedFormat, THREE.UnsignedByteType);
  ids.magFilter = THREE.NearestFilter;
  ids.minFilter = THREE.NearestFilter;
  ids.generateMipmaps = false;
  // Ancho que no es múltiplo de 4: sin esto WebGL desalinea las filas.
  ids.unpackAlignment = 1;
  ids.needsUpdate = true;
  return ids;
}

export class CityGround {
  readonly mesh: THREE.Mesh;
  private readonly uniforms: {
    uTileAtlas: { value: THREE.Texture };
    uTileIds: { value: THREE.DataTexture };
    uGridOrigin: { value: THREE.Vector2 };
    uGridSize: { value: THREE.Vector2 };
    uPlazaIds: { value: THREE.DataTexture };
    uPlazaOrigin: { value: THREE.Vector2 };
    uPlazaSize: { value: THREE.Vector2 };
    uFadeEdges: { value: THREE.Vector4 };
    uWaterFrame: { value: number };
    uRain: { value: number };
    uRainTime: { value: number };
    uPuddle: { value: THREE.Color };
    uPuddleLight: { value: THREE.Color };
    uCloudTime: { value: number };
    uCloudAmount: { value: number };
  };

  constructor(grid: TileGrid, plaza: TileGrid, p: Palette) {
    this.uniforms = {
      uTileAtlas: { value: canvasTexture(paintAtlas(p)) },
      uTileIds: { value: idsTexture(grid) },
      uGridOrigin: { value: new THREE.Vector2(grid.originX, grid.originZ) },
      uGridSize: { value: new THREE.Vector2(grid.width, grid.depth) },
      uPlazaIds: { value: idsTexture(plaza) },
      uPlazaOrigin: { value: new THREE.Vector2(plaza.originX, plaza.originZ) },
      uPlazaSize: { value: new THREE.Vector2(plaza.width, plaza.depth) },
      uFadeEdges: { value: new THREE.Vector4() },
      uWaterFrame: { value: 0 },
      uRain: { value: 0 },
      uRainTime: { value: 0 },
      // Reflejo del cielo en el charco: mezcla de dos tokens, como las sombras.
      uPuddle: { value: new THREE.Color(p.panel).lerp(new THREE.Color(p.sky), 0.45) },
      uPuddleLight: { value: new THREE.Color(p.sky) },
      uCloudTime: { value: 0 },
      uCloudAmount: { value: 0 },
    };

    const material = new THREE.MeshLambertMaterial({ color: 0xffffff });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = GROUND_VERTEX + shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvTileWorld = (modelMatrix * vec4(transformed, 1.0)).xz;',
      );
      shader.fragmentShader = GROUND_FRAGMENT + shader.fragmentShader.replace('#include <map_fragment>', TILE_LOOKUP);
    };
    material.customProgramCacheKey = () => 'vice-aires-tilemap';

    const geometry = new THREE.PlaneGeometry(grid.width, grid.depth).rotateX(-Math.PI / 2);
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.position.set(grid.originX + grid.width / 2, 0, grid.originZ + grid.depth / 2);
    this.mesh.name = 'piso';
    this.mesh.receiveShadow = true;
  }

  update(timeSeconds: number) {
    // Tres frames de olas a paso lento: cambian píxeles enteros, no hay desplazamiento suave.
    this.uniforms.uWaterFrame.value = Math.floor(timeSeconds * 2.5) % 3;
    // Los anillos de los charcos avanzan de a pasos, como el agua.
    this.uniforms.uRainTime.value = Math.floor(timeSeconds * 6) / 6;
    // Las nubes avanzan a saltos: el borde tramado no titila de a subpíxel.
    this.uniforms.uCloudTime.value = Math.floor(timeSeconds * 4) / 4;
  }

  /** 0 seco, 1 lluvia plena: piso oscuro y charcos que crecen con la intensidad. */
  setRain(amount: number) {
    this.uniforms.uRain.value = amount;
  }

  /** Cuánto cubren las sombras de las nubes (0 de noche; más con lluvia). */
  setClouds(amount: number) {
    this.uniforms.uCloudAmount.value = amount;
  }

  /** Qué bordes del mapa se desvanecen: los que quedan al fondo de la vista. */
  setFadeFacing(yawDeg: number) {
    this.uniforms.uFadeEdges.value.fromArray(fadeEdgeWeights(yawDeg));
  }

  dispose() {
    this.uniforms.uTileAtlas.value.dispose();
    this.uniforms.uTileIds.value.dispose();
    this.uniforms.uPlazaIds.value.dispose();
  }
}
