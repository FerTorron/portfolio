import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CAMERA_PITCH, CAMERA_YAW, PPU } from '@/game/core/camera';
import type { Engine } from '@/game/core/engine';
import type { Axis } from '@/game/core/input';
import { readPalette, type Palette, type PaletteToken } from '@/game/core/palette';
import { canvasTexture, outlineCanvas, paintCanvas } from '@/game/core/texture';
import {
  FACINGS,
  FRAME_HEIGHT,
  FRAME_WIDTH,
  SHEET_COLUMNS,
  createPlayerSheet,
} from '@/game/entities/art/player-sheet';
import { defaultSwapColors } from '@/game/entities/palette-swap';
import { Player } from '@/game/entities/player';
import { CharacterSprite } from '@/game/entities/sprite';
import { CollisionGrid } from './collision';
import { Lighting } from './lighting';

/*
 * Escena de prueba de los Hitos 0 y 1: el look HD-2D y el movimiento del jugador
 * sobre una grilla de colisiones. Todo el arte se genera por código con la paleta.
 * Se reemplaza por city.ts en el Hito 3.
 */

export type CameraMode = 'seguir' | 'paneo' | 'orbita' | 'quieta';
export type ShadowKind = 'suave' | 'dura';

export interface StyleTestSettings {
  render: { internalHeight: number; pixelated: boolean; normalEdge: number; depthEdge: number };
  camera: { mode: CameraMode; speed: number; snap: boolean };
  player: {
    speed: number;
    stride: number;
    showCollision: boolean;
    subpixel: boolean;
    depthBias: number;
    skin: string;
    shirt: string;
    hair: string;
  };
  light: {
    elevation: number;
    azimuth: number;
    intensity: number;
    color: string;
    fillIntensity: number;
    fillSky: string;
    fillGround: string;
    shadows: ShadowKind;
  };
  /** near y far se miden desde el foco de la cámara, sobre el eje de visión. */
  fog: { enabled: boolean; near: number; far: number; color: string };
  palms: { rotation: number; upNormals: boolean };
}

interface BuildingSpec {
  name: string;
  height: number;
  wall: PaletteToken;
  x: number;
  z: number;
}

const DEG = Math.PI / 180;
const GROUND_SIZE = 32;
/** Una textura de fachada de 64 px cubre 4 unidades: un piso de edificio. */
const FACADE_UNITS = 64 / PPU;
const BUILDING_SIZE = 4;
const BUILDINGS: readonly BuildingSpec[] = [
  { name: 'edificio-a', height: 8, wall: 'coral', x: -4, z: -4 },
  // Ubicados para que ninguno quede entero bajo la sombra del otro con el sol por defecto.
  { name: 'edificio-b', height: 12, wall: 'sky', x: -8, z: 2 },
];
const PALM_POSITIONS: readonly [number, number][] = [
  [0, -4],
  [3, 3],
  [-3, 5],
  [8, 4],
];
const PALM_TRUNK_RADIUS = 0.3;
export const PLAYER_SPAWN = { x: 0.5, z: 0.5 } as const;
/**
 * Cuánto se adelanta el sprite hacia la cámara para no meterse en las paredes.
 * Medido: sin sesgo se mete en el muro; desde 0.1 no. Con 0.5 o más queda
 * delante de hojas de palmera que deberían taparlo.
 */
const SPRITE_DEPTH_BIAS = 0.25;

function defaultSettings(p: Palette): StyleTestSettings {
  const sunColor = new THREE.Color(p.orange).lerp(new THREE.Color(p.cream), 0.35);
  const swap = defaultSwapColors(p);
  return {
    render: { internalHeight: 270, pixelated: true, normalEdge: 0, depthEdge: 0 },
    camera: { mode: 'seguir', speed: 1, snap: true },
    player: {
      speed: 5,
      stride: 0.45,
      showCollision: false,
      subpixel: false,
      depthBias: SPRITE_DEPTH_BIAS,
      ...swap,
    },
    // Elegidos comparando capturas: piso luminoso, fachadas sin quemarse y sombras
    // turquesa suaves (con --teal puro la sombra sobre la arena se ve verde).
    light: {
      elevation: 22,
      azimuth: -30,
      intensity: 6,
      color: `#${sunColor.getHexString()}`,
      fillIntensity: 1.4,
      fillSky: p.sky,
      fillGround: p.peach,
      // PCF ('suave') rota sus muestras con ruido anclado a gl_FragCoord: al desplazarse
      // la cámara las penumbras hierven aunque haya snap. BasicShadowMap cumple la regla 2.
      shadows: 'dura',
    },
    fog: { enabled: true, near: 12, far: 50, color: p.orange },
    palms: { rotation: 0, upNormals: true },
  };
}

export class StyleTest {
  readonly settings: StyleTestSettings;
  readonly lighting: Lighting;
  readonly collision: CollisionGrid;
  readonly player: Player;

  private readonly palms: THREE.InstancedMesh;
  private palmUpNormals: boolean;
  private readonly collisionOverlay: THREE.InstancedMesh;
  private readonly fog: THREE.Fog;
  private phase = 0;
  private orbitYaw = CAMERA_YAW;
  private readonly axisRight = new THREE.Vector3();
  private readonly axisUp = new THREE.Vector3();

  constructor(private readonly engine: Engine) {
    const palette = readPalette();
    this.settings = defaultSettings(palette);

    const scene = engine.scene;
    scene.add(createGround(palette));
    for (const spec of BUILDINGS) scene.add(createBuilding(palette, spec));

    this.palmUpNormals = this.settings.palms.upNormals;
    this.palms = createPalms(palette, this.palmUpNormals);
    scene.add(this.palms);

    this.collision = createCollision();
    this.collisionOverlay = createCollisionOverlay(this.collision, palette);
    scene.add(this.collisionOverlay);

    const { skin, shirt, hair } = this.settings.player;
    const sprite = new CharacterSprite({
      sheet: createPlayerSheet(palette),
      columns: SHEET_COLUMNS,
      rows: FACINGS.length,
      frameWidth: FRAME_WIDTH,
      frameHeight: FRAME_HEIGHT,
      palette,
      swap: { skin, shirt, hair },
      depthBias: SPRITE_DEPTH_BIAS,
    });
    sprite.object.name = 'jugador';
    scene.add(sprite.object);
    this.player = new Player(sprite);
    this.player.teleport(PLAYER_SPAWN.x, PLAYER_SPAWN.z, engine.iso);

    this.lighting = new Lighting(scene, 26);
    this.fog = new THREE.Fog(palette.orange, 0, 1);

    this.applyRender();
    this.applyCamera();
    this.applyPlayer();
    this.applyLight();
    this.applyFog();
    this.applyPalms();
  }

  update(deltaSeconds: number, axis: Axis) {
    const { mode, speed } = this.settings.camera;
    const iso = this.engine.iso;

    // Los ángulos se actualizan antes que el jugador: su sprite se redondea con la base de la cámara.
    if (mode === 'orbita') {
      // Rotar la cámara hace vibrar los bordes aunque haya snap: el juego nunca rota.
      this.orbitYaw = (this.orbitYaw + deltaSeconds * speed * 8) % 360;
      iso.setAngles(CAMERA_PITCH, this.orbitYaw);
    }

    this.player.update(deltaSeconds, axis, iso, this.collision);

    if (mode === 'seguir') {
      iso.focus.copy(this.player.position);
    } else if (mode === 'paneo') {
      // Recorrido lento que llega cerca del borde lejano del piso, donde se ve el cielo.
      this.phase += deltaSeconds * speed;
      const along = 2 + Math.sin(this.phase * 0.21) * 10;
      const across = Math.sin(this.phase * 0.13 + 1) * 6;
      iso.groundAxes(this.axisRight, this.axisUp);
      iso.focus.set(0, 0, 0).addScaledVector(this.axisUp, along).addScaledVector(this.axisRight, across);
    } else if (mode === 'orbita') {
      iso.focus.set(0, 0, 0);
    }
  }

  resetPlayer() {
    this.player.teleport(PLAYER_SPAWN.x, PLAYER_SPAWN.z, this.engine.iso);
  }

  applyRender() {
    const { internalHeight, pixelated, normalEdge, depthEdge } = this.settings.render;
    const engine = this.engine;
    engine.pixelated = pixelated;
    engine.pipeline.pixelPass.normalEdgeStrength = normalEdge;
    engine.pipeline.pixelPass.depthEdgeStrength = depthEdge;
    engine.setTargetInternalHeight(internalHeight);
  }

  applyCamera() {
    const iso = this.engine.iso;
    iso.snap = this.settings.camera.snap;
    if (this.settings.camera.mode !== 'orbita') {
      this.orbitYaw = CAMERA_YAW;
      iso.setAngles(CAMERA_PITCH, CAMERA_YAW);
      this.player.syncSprite(iso);
    }
  }

  applyPlayer() {
    const s = this.settings.player;
    this.player.speed = s.speed;
    this.player.stride = s.stride;
    this.collisionOverlay.visible = s.showCollision;
    this.engine.subpixel = s.subpixel;
    this.player.sprite.setDepthBias(s.depthBias);
    this.player.sprite.setSwapColors({ skin: s.skin, shirt: s.shirt, hair: s.hair });
  }

  applyLight() {
    const light = this.settings.light;
    this.lighting.setSun(light);
    this.lighting.setFill({
      intensity: light.fillIntensity,
      skyColor: light.fillSky,
      groundColor: light.fillGround,
    });
    this.player.sprite.setSunAzimuth(light.azimuth);

    const shadowMap = this.engine.renderer.shadowMap;
    const type = light.shadows === 'dura' ? THREE.BasicShadowMap : THREE.PCFShadowMap;
    if (shadowMap.type !== type) {
      shadowMap.type = type;
      this.invalidateMaterials();
    }
  }

  applyFog() {
    const { enabled, near, far, color } = this.settings.fog;
    const distance = this.engine.iso.distance;
    this.fog.color.set(color);
    this.fog.near = distance + near;
    this.fog.far = distance + Math.max(far, near + 0.1);

    const scene = this.engine.scene;
    const next = enabled ? this.fog : null;
    if (scene.fog !== next) {
      scene.fog = next;
      this.invalidateMaterials();
    }
  }

  applyPalms() {
    const { rotation, upNormals } = this.settings.palms;
    if (upNormals !== this.palmUpNormals) {
      this.palms.geometry.dispose();
      this.palms.geometry = createPalmGeometry(upNormals);
      this.palmUpNormals = upNormals;
    }

    const matrix = new THREE.Matrix4();
    const position = new THREE.Vector3();
    const rotationQ = new THREE.Quaternion().setFromAxisAngle(THREE.Object3D.DEFAULT_UP, rotation * DEG);
    const scale = new THREE.Vector3(1, 1, 1);
    PALM_POSITIONS.forEach(([x, z], i) => {
      this.palms.setMatrixAt(i, matrix.compose(position.set(x, 0, z), rotationQ, scale));
    });
    this.palms.instanceMatrix.needsUpdate = true;
    this.palms.computeBoundingSphere();
  }

  /** Fog y tipo de sombra forman parte del shader: los materiales se recompilan. */
  private invalidateMaterials() {
    this.engine.scene.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      const materials: THREE.Material[] = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) material.needsUpdate = true;
      if (object.customDepthMaterial) object.customDepthMaterial.needsUpdate = true;
    });
  }
}

// ── Colisiones ──────────────────────────────────────────────────────────────

function createCollision() {
  const half = GROUND_SIZE / 2;
  const grid = new CollisionGrid(GROUND_SIZE, GROUND_SIZE, -half, -half, 1);
  for (const b of BUILDINGS) {
    grid.blockRect({
      minX: b.x - BUILDING_SIZE / 2,
      maxX: b.x + BUILDING_SIZE / 2,
      minZ: b.z - BUILDING_SIZE / 2,
      maxZ: b.z + BUILDING_SIZE / 2,
    });
  }
  for (const [x, z] of PALM_POSITIONS) {
    grid.blockRect({
      minX: x - PALM_TRUNK_RADIUS,
      maxX: x + PALM_TRUNK_RADIUS,
      minZ: z - PALM_TRUNK_RADIUS,
      maxZ: z + PALM_TRUNK_RADIUS,
    });
  }
  return grid;
}

/** Celdas bloqueadas pintadas sobre el piso (solo debug, apagado por defecto). */
function createCollisionOverlay(grid: CollisionGrid, p: Palette) {
  const cells = grid.blockedCells();
  const geometry = new THREE.PlaneGeometry(grid.cellSize, grid.cellSize).rotateX(-Math.PI / 2);
  const material = new THREE.MeshBasicMaterial({
    color: p.pink,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  });
  const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, cells.length));
  const matrix = new THREE.Matrix4();
  cells.forEach(({ col, row }, i) => {
    mesh.setMatrixAt(
      i,
      matrix.makeTranslation(
        grid.originX + (col + 0.5) * grid.cellSize,
        0.03,
        grid.originZ + (row + 0.5) * grid.cellSize,
      ),
    );
  });
  mesh.count = cells.length;
  mesh.name = 'debug-colisiones';
  mesh.visible = false;
  return mesh;
}

// ── Piso ────────────────────────────────────────────────────────────────────

function createGround(p: Palette) {
  // Un baldosón de 16 px por unidad de mundo.
  const tile = paintCanvas(PPU, PPU, ({ px, rect }) => {
    rect(0, 0, PPU, PPU, p.sand);
    rect(0, 0, PPU, 1, p.peach);
    rect(0, 0, 1, PPU, p.peach);
    px(5, 6, p.cream);
    px(6, 6, p.cream);
    px(11, 11, p.cream);
    px(9, 3, p.peach);
    px(3, 12, p.peach);
  });

  const material = new THREE.MeshLambertMaterial({ map: canvasTexture(tile, [GROUND_SIZE, GROUND_SIZE]) });
  const geometry = new THREE.PlaneGeometry(GROUND_SIZE, GROUND_SIZE).rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'piso';
  mesh.receiveShadow = true;
  return mesh;
}

// ── Edificios ───────────────────────────────────────────────────────────────

function createFacadeSprite(p: Palette, wall: string) {
  const trim = p.cream;
  return paintCanvas(64, 64, ({ px, rect }) => {
    rect(0, 0, 64, 64, wall);

    // Cornisa con moldura
    rect(0, 0, 64, 3, trim);
    rect(0, 3, 64, 1, p.line);

    // Ventanas balconeras
    for (const x of [9, 37]) {
      rect(x - 2, 11, 22, 2, trim);
      rect(x - 1, 13, 20, 33, trim);
      rect(x, 14, 18, 32, p.panel);
      rect(x + 8, 14, 2, 32, trim);
      for (let i = 0; i < 5; i++) px(x + 2 + i, 20 - i, p.sky);
      for (let i = 0; i < 3; i++) px(x + 11 + i, 22 - i, p.sky);
    }

    // Balcón de hierro forjado
    rect(3, 36, 58, 1, p.night);
    for (let x = 3; x < 61; x += 3) rect(x, 37, 1, 9, p.night);
    rect(2, 46, 60, 2, trim);
    rect(2, 48, 60, 1, p.line);

    // División entre pisos
    rect(0, 63, 64, 1, p.line);
  });
}

function createRoofTile(p: Palette) {
  return paintCanvas(PPU, PPU, ({ px, rect }) => {
    rect(0, 0, PPU, PPU, p.peach);
    rect(0, 0, PPU, 1, p.coral);
    rect(0, 0, 1, PPU, p.coral);
    px(7, 8, p.sand);
  });
}

function createBuilding(p: Palette, spec: BuildingSpec) {
  // La fachada se repite en vertical para mantener 16 px por unidad.
  const facade = canvasTexture(createFacadeSprite(p, p[spec.wall]), [
    BUILDING_SIZE / FACADE_UNITS,
    spec.height / FACADE_UNITS,
  ]);
  const roof = canvasTexture(createRoofTile(p), [BUILDING_SIZE, BUILDING_SIZE]);
  const side = new THREE.MeshLambertMaterial({ map: facade });
  const top = new THREE.MeshLambertMaterial({ map: roof });

  const geometry = new THREE.BoxGeometry(BUILDING_SIZE, spec.height, BUILDING_SIZE).translate(0, spec.height / 2, 0);
  // Orden de caras de BoxGeometry: +x, -x, +y, -y, +z, -z
  const mesh = new THREE.Mesh(geometry, [side, side, top, top, side, side]);
  mesh.name = spec.name;
  mesh.position.set(spec.x, 0, spec.z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// ── Palmeras ────────────────────────────────────────────────────────────────

function createPalmSprite(p: Palette) {
  const canvas = paintCanvas(32, 64, ({ px, rect }) => {
    // Tronco: de la base (y = 63) a la copa (y = 21), con una curva suave.
    for (let y = 21; y < 64; y++) {
      const t = (63 - y) / 42;
      const cx = 14 + Math.round(Math.sin(t * Math.PI * 0.5) * 2);
      const width = y > 59 ? 4 : 3;
      rect(cx - 1, y, width, 1, y % 3 === 0 ? p.orange : p.peach);
      px(cx - 1, y, p.coral);
    }

    // Hojas: curvas cuadráticas desde la copa, con foliolos que cuelgan.
    const crownX = 16;
    const crownY = 20;
    const fronds: readonly [number, number][] = [
      [-13, 7],
      [13, 8],
      [-12, -1],
      [12, -2],
      [-6, 13],
      [7, 12],
      [-4, -10],
      [5, -9],
    ];
    for (const [dx, dy] of fronds) {
      const controlX = crownX + dx * 0.5;
      const controlY = crownY + Math.min(dy, 0) - 7;
      const endX = crownX + dx;
      const endY = crownY + dy;
      for (let i = 0; i <= 40; i++) {
        const t = i / 40;
        const a = (1 - t) * (1 - t);
        const b = 2 * (1 - t) * t;
        const c = t * t;
        const x = Math.round(a * crownX + b * controlX + c * endX);
        const y = Math.round(a * crownY + b * controlY + c * endY);
        px(x, y, p.teal);
        if (i % 4 === 0 && t > 0.2) rect(x, y + 1, 1, Math.round(3 * (1 - t)) + 1, p.teal);
      }
    }

    // Cocos
    rect(15, 20, 2, 2, p.amber);
    px(17, 21, p.orange);
  });
  outlineCanvas(canvas, p.line);
  return canvas;
}

/**
 * Dos planos cruzados en X. Cada plano lleva su cara trasera explícita (con U
 * espejada, misma silueta en el mundo) en vez de DoubleSide: así las normales
 * pueden apuntar hacia arriba en ambas caras y ningún plano queda negro.
 */
function createPalmGeometry(upNormals: boolean) {
  const width = 32 / PPU;
  const height = 64 / PPU;
  const quads: THREE.BufferGeometry[] = [];

  for (const angle of [0, Math.PI / 2]) {
    for (const back of [false, true]) {
      const quad = new THREE.PlaneGeometry(width, height);
      if (back) {
        const uv = quad.getAttribute('uv');
        for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
        quad.rotateY(Math.PI);
      }
      quad.translate(0, height / 2, 0).rotateY(angle);
      quads.push(quad);
    }
  }

  const geometry = mergeGeometries(quads);
  for (const quad of quads) quad.dispose();
  if (!geometry) throw new Error('No se pudo fusionar la geometría de la palmera');

  if (upNormals) {
    const normal = geometry.getAttribute('normal');
    for (let i = 0; i < normal.count; i++) normal.setXYZ(i, 0, 1, 0);
    normal.needsUpdate = true;
  }
  return geometry;
}

function createPalms(p: Palette, upNormals: boolean) {
  const material = new THREE.MeshLambertMaterial({
    map: canvasTexture(createPalmSprite(p)),
    // Recorte duro, sin blending: bordes nítidos y sin problemas de orden.
    alphaTest: 0.5,
  });
  const mesh = new THREE.InstancedMesh(createPalmGeometry(upNormals), material, PALM_POSITIONS.length);
  mesh.name = 'palmeras';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}
