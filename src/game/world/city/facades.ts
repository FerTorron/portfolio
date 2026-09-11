import * as THREE from 'three';
import type { Palette, PaletteToken } from '@/game/core/palette';
import { canvasTexture, paintCanvas, type Painter } from '@/game/core/texture';
import { FLOOR_HEIGHT, type CityBuilding, type Facing, type GroundStyle, type UpperStyle } from './layout';

/*
 * Fachadas híbridas porteño-miamenses: arriba balcones de hierro, ventanas art decó
 * y cornisas; abajo locales con marquesina rayada, puertas y persianas. Cada módulo
 * mide 64×96 px (4 × 6 unidades: 16 px por unidad) y se pinta una vez por color de
 * pared en un atlas. Todos los edificios de la ciudad son un único mesh.
 */

const MODULE_W = 64;
const MODULE_H = 96;
const MODULE_UNITS_W = MODULE_W / 16;

const KINDS = [
  'balcon',
  'deco',
  'liso',
  'balcon-top',
  'deco-top',
  'liso-top',
  'ground-local',
  'ground-puerta',
  'ground-garage',
  'ground-liso',
  'lateral',
  'lateral-top',
  'techo',
  'interior',
] as const;
type Kind = (typeof KINDS)[number];

const WALLS: readonly PaletteToken[] = ['peach', 'sky', 'coral', 'sand', 'cream', 'amber', 'pink', 'violet', 'line'];

type ModulePainter = (painter: Painter, wall: string, p: Palette) => void;

function glass(painter: Painter, x: number, y: number, w: number, h: number, p: Palette) {
  painter.rect(x, y, w, h, p.panel);
  for (let i = 0; i < Math.min(w, h) / 2; i++) painter.px(x + 2 + i, y + h / 2 - i, p.sky);
  for (let i = 0; i < Math.min(w, h) / 4; i++) painter.px(x + w - 4 - i, y + 3 + i, p.violet);
}

function cornice(painter: Painter, p: Palette) {
  painter.rect(0, 0, MODULE_W, 7, p.cream);
  painter.rect(0, 7, MODULE_W, 1, p.line);
  for (let x = 2; x < MODULE_W; x += 4) painter.px(x, 5, p.peach);
}

function floorBand(painter: Painter, p: Palette) {
  painter.rect(0, MODULE_H - 3, MODULE_W, 2, p.cream);
  painter.rect(0, MODULE_H - 1, MODULE_W, 1, p.line);
}

const upperBalcon: ModulePainter = (painter, wall, p) => {
  const { rect } = painter;
  rect(0, 0, MODULE_W, MODULE_H, wall);
  // Dintel con moldura francesa
  rect(15, 12, 34, 4, p.cream);
  rect(15, 16, 34, 1, p.line);
  rect(19, 17, 26, 62, p.cream);
  glass(painter, 21, 19, 22, 58, p);
  rect(31, 19, 2, 58, p.cream);
  // Balcón de hierro forjado
  rect(11, 62, 42, 1, p.night);
  for (let x = 11; x < 53; x += 3) rect(x, 63, 1, 15, p.night);
  for (let x = 12; x < 52; x += 6) painter.px(x + 1, 70, p.night);
  rect(9, 78, 46, 3, p.cream);
  rect(9, 81, 46, 1, p.line);
  floorBand(painter, p);
};

const upperDeco: ModulePainter = (painter, wall, p) => {
  const { rect, px } = painter;
  rect(0, 0, MODULE_W, MODULE_H, wall);
  // Pilastras y banda art decó
  rect(2, 0, 4, MODULE_H, p.cream);
  rect(58, 0, 4, MODULE_H, p.cream);
  rect(6, 10, 52, 3, p.cream);
  for (let x = 10; x < 56; x += 8) px(x, 11, p.amber);
  for (const x of [14, 36]) {
    rect(x - 1, 21, 16, 60, p.cream);
    glass(painter, x, 22, 14, 58, p);
    rect(x, 50, 14, 1, p.cream);
    // Remate escalonado
    rect(x + 3, 17, 8, 2, p.cream);
    rect(x + 5, 15, 4, 2, p.cream);
  }
  floorBand(painter, p);
};

const upperLiso: ModulePainter = (painter, wall, p) => {
  const { rect } = painter;
  rect(0, 0, MODULE_W, MODULE_H, wall);
  rect(17, 27, 30, 42, p.cream);
  glass(painter, 19, 29, 26, 38, p);
  rect(15, 69, 34, 3, p.cream);
  rect(15, 72, 34, 1, p.line);
  floorBand(painter, p);
};

const withCornice =
  (base: ModulePainter): ModulePainter =>
  (painter, wall, p) => {
    base(painter, wall, p);
    cornice(painter, p);
  };

const groundLocal: ModulePainter = (painter, wall, p) => {
  const { rect, px } = painter;
  rect(0, 0, MODULE_W, MODULE_H, wall);
  // Marquesina rayada estilo Ocean Drive
  for (let x = 0; x < MODULE_W; x += 8) {
    rect(x, 20, 4, 14, p.pink);
    rect(x + 4, 20, 4, 14, p.cream);
  }
  for (let x = 0; x < MODULE_W; x += 8) {
    rect(x, 34, 4, 3, p.pink);
    px(x + 5, 34, p.cream);
  }
  rect(0, 37, MODULE_W, 2, p.line);
  // Vidriera
  rect(4, 42, 56, 46, p.cream);
  glass(painter, 6, 44, 52, 42, p);
  rect(30, 44, 2, 42, p.cream);
  // Zócalo
  rect(0, 88, MODULE_W, 8, p.line);
  rect(0, 88, MODULE_W, 1, p.night);
};

const groundPuerta: ModulePainter = (painter, wall, p) => {
  const { rect, px } = painter;
  rect(0, 0, MODULE_W, MODULE_H, wall);
  rect(18, 28, 28, 60, p.cream);
  glass(painter, 21, 31, 22, 9, p);
  rect(21, 42, 22, 46, p.panel);
  rect(31, 42, 2, 46, p.line);
  px(28, 64, p.amber);
  px(35, 64, p.amber);
  // Farolito de pared
  rect(8, 40, 4, 6, p.night);
  rect(9, 41, 2, 3, p.amber);
  rect(0, 88, MODULE_W, 8, p.line);
};

const groundGarage: ModulePainter = (painter, wall, p) => {
  const { rect } = painter;
  rect(0, 0, MODULE_W, MODULE_H, wall);
  rect(2, 18, 60, 6, p.cream);
  for (let y = 26; y < 88; y += 4) {
    rect(4, y, 56, 3, p.panel);
    rect(4, y + 3, 56, 1, p.night);
  }
  rect(0, 88, MODULE_W, 8, p.line);
};

const groundLiso: ModulePainter = (painter, wall, p) => {
  const { rect } = painter;
  rect(0, 0, MODULE_W, MODULE_H, wall);
  rect(26, 44, 12, 8, p.cream);
  rect(27, 45, 10, 6, p.line);
  rect(0, 84, MODULE_W, 12, p.line);
  rect(0, 84, MODULE_W, 1, p.cream);
};

const lateral: ModulePainter = (painter, wall, p) => {
  const { rect } = painter;
  rect(0, 0, MODULE_W, MODULE_H, wall);
  rect(24, 32, 16, 24, p.cream);
  glass(painter, 26, 34, 12, 20, p);
  floorBand(painter, p);
};

const techo: ModulePainter = (painter, _wall, p) => {
  const { rect, px } = painter;
  rect(0, 0, MODULE_W, MODULE_W, p.peach);
  for (let i = 0; i < MODULE_W; i += 16) {
    rect(i, 0, 1, MODULE_W, p.coral);
    rect(0, i, MODULE_W, 1, p.coral);
  }
  rect(40, 20, 10, 8, p.sand);
  rect(40, 28, 10, 2, p.line);
  px(12, 44, p.cream);
};

const interior: ModulePainter = (painter, _wall, p) => {
  const { rect } = painter;
  rect(0, 0, MODULE_W, MODULE_H, p.cream);
  for (let x = 0; x < MODULE_W; x += 8) rect(x, 0, 1, MODULE_H, p.sky);
  for (let y = 0; y < MODULE_H; y += 8) rect(0, y, MODULE_W, 1, p.sky);
  // Manguera enrollada
  rect(40, 30, 14, 14, p.teal);
  rect(43, 33, 8, 8, p.cream);
  rect(0, 88, MODULE_W, 8, p.line);
};

const PAINTERS: Record<Kind, ModulePainter> = {
  balcon: upperBalcon,
  deco: upperDeco,
  liso: upperLiso,
  'balcon-top': withCornice(upperBalcon),
  'deco-top': withCornice(upperDeco),
  'liso-top': withCornice(upperLiso),
  'ground-local': groundLocal,
  'ground-puerta': groundPuerta,
  'ground-garage': groundGarage,
  'ground-liso': groundLiso,
  lateral,
  'lateral-top': withCornice(lateral),
  techo,
  interior,
};

export function createFacadeAtlas(p: Palette) {
  const canvas = paintCanvas(KINDS.length * MODULE_W, WALLS.length * MODULE_H, (painter) => {
    KINDS.forEach((kind, col) => {
      WALLS.forEach((wall, row) => {
        const ox = col * MODULE_W;
        const oy = row * MODULE_H;
        const offset: Painter = {
          ctx: painter.ctx,
          px: (x, y, c) => painter.px(ox + x, oy + y, c),
          rect: (x, y, w, h, c) => painter.rect(ox + x, oy + y, w, h, c),
        };
        PAINTERS[kind](offset, p[wall], p);
      });
    });
  });
  return canvasTexture(canvas);
}

// ── Geometría ───────────────────────────────────────────────────────────────

const ATLAS_W = KINDS.length * MODULE_W;
const ATLAS_H = WALLS.length * MODULE_H;

class FacadeBuilder {
  readonly positions: number[] = [];
  readonly normals: number[] = [];
  readonly uvs: number[] = [];
  /** Un valor al azar (determinista) por módulo: decide qué ventanas se prenden de noche. */
  readonly glows: number[] = [];
  private glowSeed = 1;

  /** Un módulo: `frac` recorta el ancho (el último módulo de una fachada que no es múltiplo de 4). */
  quad(
    bl: THREE.Vector3,
    right: THREE.Vector3,
    up: THREE.Vector3,
    width: number,
    height: number,
    normal: THREE.Vector3,
    kind: Kind,
    wall: PaletteToken,
    frac = 1,
    vFrac = 1,
  ) {
    const col = KINDS.indexOf(kind);
    const row = Math.max(0, WALLS.indexOf(wall));
    const u0 = (col * MODULE_W) / ATLAS_W;
    const u1 = (col * MODULE_W + MODULE_W * frac) / ATLAS_W;
    const vTop = 1 - (row * MODULE_H) / ATLAS_H;
    const vBottom = 1 - (row * MODULE_H + MODULE_H * vFrac) / ATLAS_H;

    const br = bl.clone().addScaledVector(right, width);
    const tl = bl.clone().addScaledVector(up, height);
    const tr = br.clone().addScaledVector(up, height);
    this.glowSeed = (this.glowSeed * 1664525 + 1013904223) >>> 0;
    const glow = this.glowSeed / 0x100000000;
    const push = (v: THREE.Vector3, u: number, vv: number) => {
      this.positions.push(v.x, v.y, v.z);
      this.normals.push(normal.x, normal.y, normal.z);
      this.uvs.push(u, vv);
      this.glows.push(glow);
    };
    push(bl, u0, vBottom);
    push(br, u1, vBottom);
    push(tr, u1, vTop);
    push(bl, u0, vBottom);
    push(tr, u1, vTop);
    push(tl, u0, vTop);
  }

  build() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    geometry.setAttribute('aGlow', new THREE.Float32BufferAttribute(this.glows, 1));
    return geometry;
  }
}

/**
 * Ventanas y vidrieras prendidas de noche: los píxeles de vidrio (--panel) de algunos
 * módulos suman una emisión ámbar. Se decide por módulo, así nunca queda media ventana.
 */
export function addWindowGlow(mesh: THREE.Mesh, p: Palette) {
  const uniforms = {
    uWindowGlow: { value: 0 },
    uGlassColor: { value: new THREE.Color(p.panel) },
    uGlowColor: { value: new THREE.Color(p.amber) },
  };
  const material = mesh.material as THREE.Material;
  const previous = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    previous.call(material, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aGlow;\nvarying float vGlow;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = aGlow;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying float vGlow;\nuniform float uWindowGlow;\nuniform vec3 uGlassColor;\nuniform vec3 uGlowColor;',
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
if (uWindowGlow > 0.0) {
  float glass = 1.0 - step(0.02, distance(diffuseColor.rgb, uGlassColor));
  totalEmissiveRadiance += uGlowColor * (glass * step(0.45, vGlow) * uWindowGlow);
}`,
      );
  };
  const key = material.customProgramCacheKey.bind(material);
  material.customProgramCacheKey = () => `${key()}|vice-aires-window-glow`;
  material.needsUpdate = true;
  return {
    setNight(amount: number) {
      uniforms.uWindowGlow.value = amount * 0.9;
    },
  };
}

const UP = new THREE.Vector3(0, 1, 0);

type FaceRole = 'front' | 'visible' | 'back';

function upperKind(style: UpperStyle, top: boolean): Kind {
  return (top ? `${style}-top` : style) as Kind;
}

function groundKind(style: GroundStyle): Kind | null {
  if (style === 'abierto') return null;
  return `ground-${style}` as Kind;
}

function addWall(
  builder: FacadeBuilder,
  b: CityBuilding,
  bl: THREE.Vector3,
  right: THREE.Vector3,
  normal: THREE.Vector3,
  width: number,
  role: FaceRole,
) {
  const columns = Math.ceil(width / MODULE_UNITS_W - 1e-6);
  for (let floor = 0; floor < b.floors; floor++) {
    const top = floor === b.floors - 1 && b.floors > 1;
    let kind: Kind | null;
    if (floor === 0) {
      kind = role === 'front' ? groundKind(b.ground) : role === 'visible' && !b.filler ? 'ground-liso' : 'lateral';
    } else if (role === 'front') {
      kind = upperKind(b.upper, top);
    } else {
      kind = top ? 'lateral-top' : 'lateral';
    }
    if (!kind) continue;
    for (let c = 0; c < columns; c++) {
      const colWidth = Math.min(MODULE_UNITS_W, width - c * MODULE_UNITS_W);
      const origin = bl.clone().addScaledVector(right, c * MODULE_UNITS_W).addScaledVector(UP, floor * FLOOR_HEIGHT);
      builder.quad(origin, right, UP, colWidth, FLOOR_HEIGHT, normal, kind, b.wall, colWidth / MODULE_UNITS_W);
    }
  }
}

function addRoof(builder: FacadeBuilder, x0: number, z0: number, x1: number, z1: number, y: number) {
  const right = new THREE.Vector3(1, 0, 0);
  const up = new THREE.Vector3(0, 0, -1);
  const normal = new THREE.Vector3(0, 1, 0);
  const roofTexUnits = MODULE_W / 16;
  for (let x = x0; x < x1; x += roofTexUnits) {
    for (let z = z1; z > z0; z -= roofTexUnits) {
      const w = Math.min(roofTexUnits, x1 - x);
      const h = Math.min(roofTexUnits, z - z0);
      // El techo usa el cuadrado superior de 64×64 de su celda.
      builder.quad(new THREE.Vector3(x, y, z), right, up, w, h, normal, 'techo', 'peach', w / roofTexUnits, (h / roofTexUnits) * (MODULE_W / MODULE_H));
    }
  }
}

/** Lavadero: frente de planta baja abierto con paredes y techo interiores visibles. */
function addOpenGroundInterior(builder: FacadeBuilder, b: CityBuilding) {
  const inset = 2;
  // Pared del fondo mirando a la calle (+x)
  addWall(
    builder,
    { ...b, floors: 1, ground: 'liso' },
    new THREE.Vector3(b.x0 + inset, 0, b.z1),
    new THREE.Vector3(0, 0, -1),
    new THREE.Vector3(1, 0, 0),
    b.z1 - b.z0,
    'back',
  );
  const depth = b.x1 - (b.x0 + inset);
  const columns = Math.ceil(depth / MODULE_UNITS_W);
  for (let c = 0; c < columns; c++) {
    const w = Math.min(MODULE_UNITS_W, depth - c * MODULE_UNITS_W);
    // Pared lateral interior visible (+z) y la opuesta (-z)
    builder.quad(new THREE.Vector3(b.x0 + inset + c * MODULE_UNITS_W, 0, b.z0 + 0.01), new THREE.Vector3(1, 0, 0), UP, w, FLOOR_HEIGHT, new THREE.Vector3(0, 0, 1), 'interior', 'cream', w / MODULE_UNITS_W);
    builder.quad(new THREE.Vector3(b.x1 - c * MODULE_UNITS_W, 0, b.z1 - 0.01), new THREE.Vector3(-1, 0, 0), UP, w, FLOOR_HEIGHT, new THREE.Vector3(0, 0, -1), 'interior', 'cream', w / MODULE_UNITS_W);
  }
  // Techo del local mirando hacia abajo: tapa el sol y proyecta la sombra interior.
  const down = new THREE.Vector3(0, -1, 0);
  builder.quad(new THREE.Vector3(b.x0, FLOOR_HEIGHT, b.z0), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), b.x1 - b.x0, b.z1 - b.z0, down, 'lateral', b.wall);
}

export function createBuildingsMesh(buildings: readonly CityBuilding[], atlas: THREE.Texture) {
  const builder = new FacadeBuilder();
  for (const b of buildings) {
    const height = b.floors * FLOOR_HEIGHT;
    const dx = b.x1 - b.x0;
    const dz = b.z1 - b.z0;
    // La cámara gira de a 90°: cualquier cara puede quedar a la vista.
    const role = (face: Facing): FaceRole => (b.front === face ? 'front' : 'visible');

    // +x: la derecha vista desde afuera va hacia -z
    if (b.ground === 'abierto' && b.front === '+x') {
      addWall(builder, { ...b, floors: b.floors }, new THREE.Vector3(b.x1, 0, b.z1), new THREE.Vector3(0, 0, -1), new THREE.Vector3(1, 0, 0), dz, role('+x'));
      addOpenGroundInterior(builder, b);
    } else {
      addWall(builder, b, new THREE.Vector3(b.x1, 0, b.z1), new THREE.Vector3(0, 0, -1), new THREE.Vector3(1, 0, 0), dz, role('+x'));
    }
    addWall(builder, b, new THREE.Vector3(b.x0, 0, b.z1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), dx, role('+z'));
    addWall(builder, b, new THREE.Vector3(b.x0, 0, b.z0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(-1, 0, 0), dz, role('-x'));
    addWall(builder, b, new THREE.Vector3(b.x1, 0, b.z0), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, -1), dx, role('-z'));
    addRoof(builder, b.x0, b.z0, b.x1, b.z1, height);
  }
  const mesh = new THREE.Mesh(builder.build(), new THREE.MeshLambertMaterial({ map: atlas }));
  mesh.name = 'edificios';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  // Un mesh que cubre toda la ciudad: nunca queda afuera del frustum.
  mesh.frustumCulled = false;
  return mesh;
}
