import * as THREE from 'three';
import type { Palette } from '@/game/core/palette';
import { canvasTexture, paintCanvas, type Painter } from '@/game/core/texture';
import { TILE } from './layout';
import type { TileGrid } from './tilemap';

/*
 * El piso de toda la ciudad es un único plano. El shader lee en qué tile cae cada
 * fragmento (textura de datos con un byte por celda) y muestrea ese tile del atlas
 * con la posición dentro de la celda. Como la coordenada local nunca sale de
 * [0, 1), un tile no puede sangrar en el vecino, algo inevitable con un atlas y UVs
 * por vértice en escorzo.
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
  [TILE.PLANTER]: (d, r, p) => {
    r(0, 0, 16, 16, p.peach);
    r(1, 1, 14, 14, p.line);
    for (const [x, y] of [
      [3, 3],
      [9, 4],
      [5, 9],
      [11, 11],
      [2, 12],
    ] as const) {
      r(x, y, 3, 2, p.teal);
      d(x + 1, y - 1, p.teal);
    }
  },
  [TILE.BUILDING]: (_d, r, p) => r(0, 0, 16, 16, p.line),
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
uniform float uWaterFrame;
varying vec2 vTileWorld;

// Umbral de Bayer 4×4 para el fundido tramado.
float bayer4(vec2 texel) {
  int x = int(mod(texel.x, 4.0));
  int y = int(mod(texel.y, 4.0));
  const mat4 m = mat4(0.0, 12.0, 3.0, 15.0, 8.0, 4.0, 11.0, 7.0, 2.0, 14.0, 1.0, 13.0, 10.0, 6.0, 9.0, 5.0);
  return (m[x][y] + 0.5) / 16.0;
}
`;

const TILE_LOOKUP = /* glsl */ `
vec2 tileGrid = vTileWorld - uGridOrigin;
vec2 tileCell = floor(tileGrid);
vec2 tileLocal = tileGrid - tileCell;
float tileId = ${TILE.WATER}.0;
if (all(greaterThanEqual(tileCell, vec2(0.0))) && all(lessThan(tileCell, uGridSize))) {
  tileId = floor(texture2D(uTileIds, (tileCell + 0.5) / uGridSize).r * 255.0 + 0.5);
}
if (tileId == ${TILE.WATER}.0) {
  tileId = uWaterFrame < 0.5 ? ${TILE.WATER}.0 : (uWaterFrame < 1.5 ? ${TILE.WATER_2}.0 : ${TILE.WATER_3}.0);
  // El agua del borde exterior se desvanece contra el cielo, en píxeles de textura fijos al mundo.
  float edge = min(tileGrid.x, tileGrid.y);
  if (edge < ${WATER_FADE}.0 && edge / ${WATER_FADE}.0 < bayer4(floor(vTileWorld * ${TILE_PX}.0))) discard;
}
vec2 atlasCell = vec2(mod(tileId, ${ATLAS_COLS}.0), floor(tileId / ${ATLAS_COLS}.0));
vec2 tileTexel = min(floor(tileLocal * ${TILE_PX}.0), vec2(${TILE_PX - 1}.0));
vec2 atlasUv = vec2(
  (atlasCell.x * ${TILE_PX}.0 + tileTexel.x + 0.5) / ${ATLAS_COLS * TILE_PX}.0,
  1.0 - (atlasCell.y * ${TILE_PX}.0 + tileTexel.y + 0.5) / ${ATLAS_ROWS * TILE_PX}.0
);
diffuseColor *= texture2D(uTileAtlas, atlasUv);
`;

export class CityGround {
  readonly mesh: THREE.Mesh;
  private readonly uniforms: {
    uTileAtlas: { value: THREE.Texture };
    uTileIds: { value: THREE.DataTexture };
    uGridOrigin: { value: THREE.Vector2 };
    uGridSize: { value: THREE.Vector2 };
    uWaterFrame: { value: number };
  };

  constructor(grid: TileGrid, p: Palette) {
    const ids = new THREE.DataTexture(grid.tiles, grid.width, grid.depth, THREE.RedFormat, THREE.UnsignedByteType);
    ids.magFilter = THREE.NearestFilter;
    ids.minFilter = THREE.NearestFilter;
    ids.generateMipmaps = false;
    // Ancho que no es múltiplo de 4: sin esto WebGL desalinea las filas.
    ids.unpackAlignment = 1;
    ids.needsUpdate = true;

    this.uniforms = {
      uTileAtlas: { value: canvasTexture(paintAtlas(p)) },
      uTileIds: { value: ids },
      uGridOrigin: { value: new THREE.Vector2(grid.originX, grid.originZ) },
      uGridSize: { value: new THREE.Vector2(grid.width, grid.depth) },
      uWaterFrame: { value: 0 },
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
  }

  dispose() {
    this.uniforms.uTileAtlas.value.dispose();
    this.uniforms.uTileIds.value.dispose();
  }
}
