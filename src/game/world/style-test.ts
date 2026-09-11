import type GUI from 'lil-gui';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PPU } from '@/game/core/camera';
import type { Engine } from '@/game/core/engine';
import type { Palette } from '@/game/core/palette';
import { canvasTexture, outlineCanvas, paintCanvas } from '@/game/core/texture';
import { BaseScene, SCENE_DEG } from './scene';
import {
  BUILDINGS,
  BUILDING_SIZE,
  GROUND_SIZE,
  PALM_POSITIONS,
  PLAYER_SPAWN,
  ZONES,
  createCollision,
  type BuildingSpec,
} from './test-layout';

/*
 * Escena de prueba de los Hitos 0 a 2 (`/vice-aires?escena=prueba`): condiciones
 * controladas para las verificaciones de render, movimiento y zonas.
 */

/** Una textura de fachada de 64 px cubre 4 unidades: un piso de edificio. */
const FACADE_UNITS = 64 / PPU;

export class StyleTest extends BaseScene {
  readonly palmSettings = { rotation: 0, upNormals: true };
  private readonly palms: THREE.InstancedMesh;
  private palmUpNormals = true;

  constructor(engine: Engine) {
    super(engine, {
      collision: createCollision(),
      zones: ZONES,
      spawn: PLAYER_SPAWN,
      shadowExtent: 26,
      followShadows: false,
      cameraBounds: null,
    });
    const scene = engine.scene;
    scene.add(createGround(this.palette));
    for (const spec of BUILDINGS) scene.add(createBuilding(this.palette, spec));
    this.palms = createPalms(this.palette, this.palmUpNormals);
    scene.add(this.palms);
    this.applyPalms();
    this.finishSetup();
  }

  applyPalms() {
    const { rotation, upNormals } = this.palmSettings;
    if (upNormals !== this.palmUpNormals) {
      this.palms.geometry.dispose();
      this.palms.geometry = createPalmGeometry(upNormals);
      this.palmUpNormals = upNormals;
    }

    const matrix = new THREE.Matrix4();
    const position = new THREE.Vector3();
    const rotationQ = new THREE.Quaternion().setFromAxisAngle(THREE.Object3D.DEFAULT_UP, rotation * SCENE_DEG);
    const scale = new THREE.Vector3(1, 1, 1);
    PALM_POSITIONS.forEach(([x, z], i) => {
      this.palms.setMatrixAt(i, matrix.compose(position.set(x, 0, z), rotationQ, scale));
    });
    this.palms.instanceMatrix.needsUpdate = true;
    this.palms.computeBoundingSphere();
  }

  addDebugControls(gui: GUI) {
    const folder = gui.addFolder('Palmeras');
    folder.add(this.palmSettings, 'rotation', 0, 90, 1).name('giro del cruce °').onChange(() => this.applyPalms());
    folder.add(this.palmSettings, 'upNormals').name('normales hacia arriba').onChange(() => this.applyPalms());
  }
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
