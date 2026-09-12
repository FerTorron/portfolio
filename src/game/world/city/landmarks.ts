import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { IsoCamera } from '@/game/core/camera';
import type { Palette } from '@/game/core/palette';
import { glyphFor } from '@/game/core/pixel-font';
import { canvasTexture, paintCanvas } from '@/game/core/texture';
import { Billboard } from '@/game/entities/billboard';
import { CharacterSprite } from '@/game/entities/sprite';
import { createCarModel } from '@/game/entities/vehicle-models';
import * as art from './art';
import { paintPixelArt } from './pixel-art';
import { SUBTE_HALF, SUBTE_STATIONS } from './transit';
import { MESSI_MURAL } from './pixel-art.generated';
import {
  BA_LETTERS,
  BEACH,
  CHORI_CART,
  CROSS_STREETS,
  FLOOR_HEIGHT,
  OBELISK,
  ROOFTOP_ADS,
  TRAFFIC,
  type CityBuilding,
  type CityProps,
} from './layout';

/** Dónde va cada cartel de techo: sobre el edificio del relleno del este que cubre su z. */
export function rooftopAdSpots(buildings: readonly CityBuilding[]) {
  return ROOFTOP_ADS.flatMap((ad) => {
    const b = buildings.find((building) => building.filler && building.x0 >= 110 && ad.z >= building.z0 && ad.z < building.z1);
    return b ? [{ ...ad, x: b.x0 + 3, y: b.floors * FLOOR_HEIGHT, z: ad.z }] : [];
  });
}
import { signalState } from './signals';

/*
 * Lo que hace reconocible a Vice Aires: el Obelisco, los carteles de cada lugar, el
 * lavadero con su auto, faroles, bancos, semáforos con un flamenco y la cabina.
 */

export interface Landmarks {
  objects: THREE.Object3D[];
  update(timeSeconds: number): void;
  setSunAzimuth(azimuthDeg: number): void;
  /** Carteles y lavador miran a la cámara después de cada giro. */
  setView(iso: IsoCamera): void;
  /** 0 de día, 1 de noche: faroles prendidos. */
  setNight(amount: number): void;
}

const byLandmark = (buildings: readonly CityBuilding[], id: CityBuilding['landmark']) => {
  const b = buildings.find((building) => building.landmark === id);
  if (!b) throw new Error(`Falta el edificio ${id}`);
  return b;
};

/** Caja con color por vértice para mergear props de geometría simple. */
function coloredBox(w: number, h: number, d: number, x: number, y: number, z: number, color: string) {
  const box = new THREE.BoxGeometry(w, h, d).toNonIndexed().translate(x, y + h / 2, z);
  const c = new THREE.Color(color);
  const colors = new Float32Array(box.getAttribute('position').count * 3);
  for (let i = 0; i < colors.length; i += 3) {
    colors[i] = c.r;
    colors[i + 1] = c.g;
    colors[i + 2] = c.b;
  }
  box.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return box;
}

function mergedMesh(parts: THREE.BufferGeometry[], name: string) {
  const geometry = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  if (!geometry) throw new Error(`No se pudo armar ${name}`);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.name = name;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}

/**
 * Bocas de subte: baranda baja crema con pasamanos, abierta hacia -x (donde se para el
 * jugador), y la escalera que baja con los escalones marcados. El cartel va aparte.
 */
function createSubteEntrances(p: Palette) {
  const parts: THREE.BufferGeometry[] = [];
  for (const { entrance: e } of SUBTE_STATIONS) {
    const wx = SUBTE_HALF.x * 2;
    const wz = SUBTE_HALF.z * 2;
    const t = 0.15;
    parts.push(
      coloredBox(t, 0.9, wz, e.x + SUBTE_HALF.x - t / 2, 0, e.z, p.cream),
      coloredBox(wx, 0.9, t, e.x, 0, e.z + SUBTE_HALF.z - t / 2, p.cream),
      coloredBox(wx, 0.9, t, e.x, 0, e.z - SUBTE_HALF.z + t / 2, p.cream),
      coloredBox(t + 0.08, 0.12, wz + 0.08, e.x + SUBTE_HALF.x - t / 2, 0.9, e.z, p.line),
      coloredBox(wx + 0.08, 0.12, t + 0.08, e.x, 0.9, e.z + SUBTE_HALF.z - t / 2, p.line),
      coloredBox(wx + 0.08, 0.12, t + 0.08, e.x, 0.9, e.z - SUBTE_HALF.z + t / 2, p.line),
      coloredBox(wx - t, 0.02, wz - t * 2, e.x - t / 2, 0, e.z, p.night),
    );
    // Escalones: franjas que se oscurecen hacia abajo (hacia +x).
    for (let i = 0; i < 5; i++) {
      parts.push(coloredBox(0.12, 0.03, wz - t * 2, e.x - SUBTE_HALF.x + 0.25 + i * 0.36, 0, e.z, i < 3 ? p.panel : p.line));
    }
    parts.push(coloredBox(0.15, 3.2, 0.15, e.x + SUBTE_HALF.x - t / 2, 0, e.z + SUBTE_HALF.z - t / 2, p.line));
  }
  return mergedMesh(parts, 'bocas-subte');
}

function createObelisk(p: Palette) {
  const { x, z, base, top, height, tip } = OBELISK;
  const b = base / 2;
  const t = top / 2;
  const positions: number[] = [];
  const uvs: number[] = [];
  // Una unidad de textura por unidad de mundo también arriba, donde la cara se angosta:
  // con la misma U abajo y arriba los bloques se comprimen hacia la punta y titilan.
  const uTopStart = (base - top) / 2;
  const uTopEnd = (base + top) / 2;
  const vTop = height / 2;
  const face = (a: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, e: THREE.Vector3) => {
    // a abajo-izq, c abajo-der, d arriba-der, e arriba-izq
    positions.push(...a.toArray(), ...c.toArray(), ...d.toArray(), ...a.toArray(), ...d.toArray(), ...e.toArray());
    uvs.push(0, 0, base, 0, uTopEnd, vTop, 0, 0, uTopEnd, vTop, uTopStart, vTop);
  };
  const v = (vx: number, vy: number, vz: number) => new THREE.Vector3(x + vx, vy, z + vz);
  face(v(-b, 0, b), v(b, 0, b), v(t, height, t), v(-t, height, t));
  face(v(b, 0, b), v(b, 0, -b), v(t, height, -t), v(t, height, t));
  face(v(b, 0, -b), v(-b, 0, -b), v(-t, height, -t), v(t, height, -t));
  face(v(-b, 0, -b), v(-b, 0, b), v(-t, height, t), v(-t, height, -t));
  const apex = v(0, height + tip, 0);
  const tri = (a: THREE.Vector3, c: THREE.Vector3) => {
    positions.push(...a.toArray(), ...c.toArray(), ...apex.toArray());
    uvs.push(0, 0, 1, 0, 0.5, 1);
  };
  tri(v(-t, height, t), v(t, height, t));
  tri(v(t, height, t), v(t, height, -t));
  tri(v(t, height, -t), v(-t, height, -t));
  tri(v(-t, height, -t), v(-t, height, t));

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();

  // Bloques de piedra de 16×32 px por módulo (1 × 2 unidades) con la ventanita de la punta.
  const stone = paintCanvas(16, 32, ({ rect, px }) => {
    rect(0, 0, 16, 32, p.cream);
    rect(0, 15, 16, 1, p.sand);
    rect(0, 31, 16, 1, p.sand);
    rect(7, 0, 1, 15, p.sand);
    rect(15, 16, 1, 15, p.sand);
    px(3, 6, p.peach);
    px(11, 22, p.peach);
  });
  const texture = canvasTexture(stone, [1, 1]);
  // canvasTexture solo activa la repetición con un repeat distinto de 1; acá las UV pasan de 1.
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ map: texture }));
  mesh.name = 'obelisco';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function createStreetFurniture(props: CityProps, buildings: readonly CityBuilding[], p: Palette) {
  const parts: THREE.BufferGeometry[] = [];
  // Tanques de agua y equipos en las terrazas: los techos dejan de ser un plano liso.
  buildings.forEach((b, i) => {
    const top = b.floors * FLOOR_HEIGHT;
    const w = b.x1 - b.x0;
    const d = b.z1 - b.z0;
    if (b.landmark || w < 8 || d < 8) return;
    const tx = b.x0 + 2.5 + ((i * 7) % Math.max(1, Math.floor(w - 5)));
    const tz = b.z0 + 2.5 + ((i * 5) % Math.max(1, Math.floor(d - 5)));
    if (i % 3 !== 2) {
      parts.push(coloredBox(0.25, 1, 0.25, tx - 0.8, top, tz - 0.8, p.line), coloredBox(0.25, 1, 0.25, tx + 0.8, top, tz + 0.8, p.line));
      parts.push(coloredBox(2.25, 1.75, 2.25, tx, top + 1, tz, i % 2 === 0 ? p.cream : p.sand));
      parts.push(coloredBox(2.5, 0.25, 2.5, tx, top + 2.75, tz, p.line));
    }
    if (i % 2 === 1) parts.push(coloredBox(1.5, 1, 1.25, b.x0 + w * 0.3, top, b.z0 + d * 0.7, p.peach));
    // Vida en las terrazas, sobre el borde +x donde no llegan los tanques.
    const edge = b.x1 - 1.2;
    if (i % 4 === 0) {
      parts.push(coloredBox(0.12, 4, 0.12, edge, top, b.z0 + 1.5, p.line));
      parts.push(coloredBox(1.6, 0.08, 0.08, edge, top + 3.1, b.z0 + 1.5, p.line));
      parts.push(coloredBox(1, 0.08, 0.08, edge, top + 3.6, b.z0 + 1.5, p.line));
    } else if (i % 4 === 1) {
      const length = Math.min(6, d - 4);
      const z0 = b.z0 + 2;
      parts.push(coloredBox(0.1, 2.2, 0.1, edge, top, z0, p.line), coloredBox(0.1, 2.2, 0.1, edge, top, z0 + length, p.line));
      parts.push(coloredBox(0.05, 0.05, length, edge, top + 2.1, z0 + length / 2, p.cream));
      const clothes = [p.pink, p.sky, p.amber, p.cream];
      for (let k = 0; k < 4; k++) {
        parts.push(coloredBox(0.08, 0.7, 0.9, edge, top + 1.35, z0 + ((k + 0.5) * length) / 4, clothes[k] ?? p.cream));
      }
    } else if (i % 4 === 2) {
      for (let k = 0; k * 2.5 + 3 < d; k++) {
        const z = b.z0 + 1.5 + k * 2.5;
        parts.push(coloredBox(0.8, 0.5, 0.8, edge + 0.2, top, z, p.orange));
        parts.push(coloredBox(0.9, 0.7, 0.9, edge + 0.2, top + 0.5, z, p.teal));
        if (k % 2 === 0) parts.push(coloredBox(0.3, 0.2, 0.3, edge + 0.2, top + 1.2, z, p.pink));
      }
    }
  });
  // Postes de los carteles de los techos (el cartel es un billboard).
  for (const ad of rooftopAdSpots(buildings)) {
    for (const dz of [-1.8, 1.8]) parts.push(coloredBox(0.2, 3.2, 0.2, ad.x, ad.y, ad.z + dz, p.line));
  }
  // Costanera: sombrillas con lona, torre de guardavidas.
  for (const umbrella of BEACH.umbrellas) {
    const [a, c] = umbrella.colors.map((token) => p[token]);
    parts.push(coloredBox(0.12, 2.6, 0.12, umbrella.x, 0, umbrella.z, p.cream));
    parts.push(coloredBox(3, 0.25, 3, umbrella.x, 2.4, umbrella.z, a ?? p.pink));
    parts.push(coloredBox(2, 0.25, 2, umbrella.x, 2.65, umbrella.z, c ?? p.cream));
    parts.push(coloredBox(0.8, 0.2, 0.8, umbrella.x, 2.9, umbrella.z, a ?? p.pink));
    parts.push(coloredBox(1.1, 0.05, 2.2, umbrella.x + 1.6, 0, umbrella.z + 0.6, c ?? p.cream));
  }
  {
    const { x, z } = BEACH.tower;
    for (const [dx, dz] of [
      [-1.1, -1],
      [1.1, -1],
      [-1.1, 1],
      [1.1, 1],
    ] as const) {
      parts.push(coloredBox(0.2, 2.5, 0.2, x + dx, 0, z + dz, p.cream));
    }
    parts.push(coloredBox(3.2, 0.2, 3, x, 2.5, z, p.sand));
    parts.push(coloredBox(2.4, 1.8, 2.2, x, 2.7, z - 0.2, p.pink));
    parts.push(coloredBox(2.42, 0.5, 2.22, x, 3.6, z - 0.2, p.sky));
    parts.push(coloredBox(3, 0.3, 2.8, x, 4.5, z - 0.2, p.cream));
    parts.push(coloredBox(0.1, 1.2, 0.1, x + 1.2, 4.8, z - 1.3, p.line));
    parts.push(coloredBox(0.8, 0.5, 0.05, x + 1.6, 5.4, z - 1.3, p.coral));
    for (let step = 0; step < 5; step++) parts.push(coloredBox(0.9, 0.1, 0.25, x, 0.5 * step, z + 1.7 + (4 - step) * 0.35, p.sand));
  }
  // Carrito de choripán: caja, franja, parrilla, ruedas y toldo.
  {
    const { x, z } = CHORI_CART;
    parts.push(coloredBox(2.2, 1.1, 1.2, x, 0.4, z, p.coral));
    parts.push(coloredBox(2.22, 0.2, 1.22, x, 1.1, z, p.cream));
    parts.push(coloredBox(1.6, 0.12, 0.9, x, 1.5, z, p.line));
    parts.push(coloredBox(0.6, 0.6, 0.15, x - 0.6, 0, z + 0.62, p.night), coloredBox(0.6, 0.6, 0.15, x + 0.6, 0, z + 0.62, p.night));
    parts.push(coloredBox(0.1, 1.8, 0.1, x - 1, 1.5, z - 0.5, p.line), coloredBox(0.1, 1.8, 0.1, x + 1, 1.5, z - 0.5, p.line));
    parts.push(coloredBox(2.6, 0.15, 1.4, x, 3.3, z - 0.1, p.amber));
    parts.push(coloredBox(2.6, 0.1, 1.4, x, 3.45, z - 0.1, p.pink));
  }
  for (const [x, z] of props.lamps) {
    parts.push(coloredBox(0.3, 9, 0.3, x, 0, z, p.night));
    parts.push(coloredBox(0.25, 0.25, 1.6, x, 9, z - 0.6, p.night));
  }
  for (const b of props.benches) {
    const [w, d] = b.along === 'x' ? [3, 0.9] : [0.9, 3];
    parts.push(coloredBox(w, 0.25, d, b.x, 0.9, b.z, p.peach));
    parts.push(coloredBox(b.along === 'x' ? w : 0.2, 0.9, b.along === 'x' ? 0.2 : d, b.x + (b.along === 'x' ? 0 : -0.35), 1.15, b.z + (b.along === 'x' ? -0.35 : 0), p.orange));
    parts.push(coloredBox(0.2, 0.9, 0.2, b.x - (b.along === 'x' ? 1.2 : 0), 0, b.z - (b.along === 'x' ? 0 : 1.2), p.line));
    parts.push(coloredBox(0.2, 0.9, 0.2, b.x + (b.along === 'x' ? 1.2 : 0), 0, b.z + (b.along === 'x' ? 0 : 1.2), p.line));
  }
  for (const light of props.trafficLights) {
    parts.push(coloredBox(0.3, 6.5, 0.3, light.x, 0, light.z, p.night));
    parts.push(coloredBox(0.8, 2.2, 0.7, light.x, 6.5, light.z, p.line));
  }
  // Refugios de colectivo: techo, parantes del lado de la vereda (sin vidrio, se ve a la gente), banco y publicidad.
  for (const stop of props.busStops) {
    const back = stop.side === 'west' ? -1 : 1;
    const bx = stop.x + back * 0.4;
    for (const dz of [-2.8, 0, 2.8]) parts.push(coloredBox(0.15, 3.6, 0.15, bx, 0, stop.z + dz, p.line));
    parts.push(coloredBox(0.1, 0.15, 5.6, bx, 3.2, stop.z, p.cream));
    parts.push(coloredBox(0.1, 0.15, 5.6, bx, 0.45, stop.z, p.cream));
    parts.push(coloredBox(1.25, 0.2, 6, stop.x, 3.6, stop.z, p.teal));
    parts.push(coloredBox(1.25, 0.1, 6, stop.x, 3.8, stop.z, p.cream));
    parts.push(coloredBox(0.5, 0.12, 2.4, stop.x + back * 0.1, 0.8, stop.z + 1.4, p.peach));
    for (const dz of [0.4, 2.4]) parts.push(coloredBox(0.1, 0.8, 0.1, stop.x + back * 0.1, 0, stop.z + dz, p.line));
    parts.push(coloredBox(0.9, 2.2, 0.15, stop.x, 0.5, stop.z - 2.85, p.amber));
    parts.push(coloredBox(0.7, 1.6, 0.17, stop.x, 0.8, stop.z - 2.85, p.pink));
  }
  return mergedMesh(parts, 'mobiliario');
}

/**
 * Plaza de la República: las letras "BA" de seto (cada píxel de la fuente es un cubo)
 * sobre su cantero y el mástil de la bandera.
 */
function createPlazaMonuments(props: CityProps, p: Palette) {
  const parts: THREE.BufferGeometry[] = [];
  const { x, z, pixel } = props.plaza.letters;
  const letterWidth = 5 * pixel;
  const total = letterWidth * 2 + BA_LETTERS.gap;
  const hedgeDark = `#${new THREE.Color(p.teal).lerp(new THREE.Color(p.line), 0.35).getHexString()}`;
  // Se arman sobre el eje x local y después se giran a la diagonal que mira a la cámara.
  const letterParts: THREE.BufferGeometry[] = [coloredBox(total + 0.4, 0.35, 1.2, 0, 0, 0, p.cream)];
  [glyphFor('B'), glyphFor('A')].forEach((glyph, g) => {
    const x0 = -total / 2 + g * (letterWidth + BA_LETTERS.gap);
    glyph.forEach((rowPixels, r) => {
      for (let c = 0; c < rowPixels.length; c++) {
        if (rowPixels[c] !== '#') continue;
        const shade = (r * 7 + c * 3 + g) % 3 === 0 ? hedgeDark : p.teal;
        letterParts.push(coloredBox(pixel, pixel, 1, x0 + (c + 0.5) * pixel, 0.35 + (6 - r) * pixel, 0, shade));
      }
    });
  });
  const letters = mergeGeometries(letterParts);
  for (const part of letterParts) part.dispose();
  if (!letters) throw new Error('No se pudieron armar las letras BA');
  parts.push(letters.rotateY(BA_LETTERS.angle).translate(x, 0, z));

  const { flag } = props.plaza;
  parts.push(coloredBox(1.2, 0.5, 1.2, flag.x, 0, flag.z, p.cream));
  parts.push(coloredBox(0.25, 14, 0.25, flag.x, 0.5, flag.z, p.cream));
  parts.push(coloredBox(0.5, 0.4, 0.5, flag.x, 14.5, flag.z, p.amber));
  return mergedMesh(parts, 'plaza-monumentos');
}

/** Separación de la pared: por delante de marcos y molduras de la fachada. */
const MURAL_OFFSET = 0.3;

/**
 * Mural de Messi en la medianera que da al cruce A, como el de la 9 de Julio: convertido
 * a pixel art de la foto que pasó Fer, arriba de la planta baja del edificio de 5 pisos.
 */
function createMural(buildings: readonly CityBuilding[], p: Palette) {
  const wall = buildings.find((b) => b.x0 === 30 && b.z1 === 58);
  if (!wall) throw new Error('Falta la medianera del mural');
  const width = MESSI_MURAL.width / 16;
  const height = MESSI_MURAL.height / 16;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshLambertMaterial({ map: canvasTexture(paintPixelArt(MESSI_MURAL, p)) }));
  mesh.position.set((wall.x0 + wall.x1) / 2, FLOOR_HEIGHT + height / 2, wall.z1 + MURAL_OFFSET);
  mesh.name = 'mural';
  mesh.receiveShadow = true;
  return mesh;
}

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/**
 * Faroles: la lámpara brilla de noche y deja en el piso un círculo de luz tramado,
 * sumado al color de abajo. Sin luces de three: la escena tiene un sol y una hemisférica.
 */
function createLampLights(props: CityProps, p: Palette) {
  const heads = props.lamps.map(([x, z]) => coloredBox(0.7, 0.45, 0.9, x, 8.6, z - 1.3, p.cream));
  const headGeometry = mergeGeometries(heads);
  for (const head of heads) head.dispose();
  if (!headGeometry) throw new Error('No se pudieron armar los faroles');
  const headMaterial = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: new THREE.Color(p.amber), emissiveIntensity: 0 });
  const headMesh = new THREE.Mesh(headGeometry, headMaterial);
  headMesh.name = 'faroles-lampara';
  headMesh.castShadow = true;
  headMesh.frustumCulled = false;

  const size = 64;
  const pool = paintCanvas(size, size, ({ px }) => {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const d = Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) / (size / 2);
        if (d >= 1) continue;
        const threshold = ((BAYER4[(y % 4) * 4 + (x % 4)] ?? 0) + 0.5) / 16;
        if ((1 - d) ** 1.2 > threshold) px(x, y, p.cream);
      }
    }
  });
  const poolMaterial = new THREE.MeshBasicMaterial({
    map: canvasTexture(pool),
    alphaTest: 0.5,
    color: new THREE.Color(p.amber),
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(size / 16, size / 16).rotateX(-Math.PI / 2), poolMaterial, props.lamps.length);
  const matrix = new THREE.Matrix4();
  props.lamps.forEach(([x, z], i) => pools.setMatrixAt(i, matrix.makeTranslation(x, 0.04, z - 1.3)));
  pools.name = 'faroles-luz-piso';
  pools.frustumCulled = false;
  pools.visible = false;
  const amber = new THREE.Color(p.amber);

  return {
    objects: [headMesh, pools],
    setNight(amount: number) {
      headMaterial.emissiveIntensity = amount * 1.1;
      pools.visible = amount > 0.05;
      poolMaterial.color.copy(amber).multiplyScalar(0.4 * amount);
    },
  };
}

/** Tres luces por semáforo; el color de cada instancia sigue el ciclo. */
function createSignalLights(props: CityProps, p: Palette) {
  const count = props.trafficLights.length * 3;
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.46, 0.46, 0.46), new THREE.MeshBasicMaterial(), count);
  const matrix = new THREE.Matrix4();
  props.trafficLights.forEach((light, i) => {
    for (let k = 0; k < 3; k++) mesh.setMatrixAt(i * 3 + k, matrix.makeTranslation(light.x + 0.2, 8.25 - k * 0.65, light.z + 0.2));
  });
  mesh.name = 'luces-semaforo';
  const on = [new THREE.Color(p.pink), new THREE.Color(p.amber), new THREE.Color(p.teal)];
  const off = new THREE.Color(p.panel);
  const setState = (timeSeconds: number) => {
    props.trafficLights.forEach((light, i) => {
      const state = signalState(light.phase, timeSeconds, TRAFFIC.lights[light.intersection]?.offset ?? 0);
      const lit = state === 'rojo' ? 0 : state === 'amarillo' ? 1 : 2;
      for (let k = 0; k < 3; k++) mesh.setColorAt(i * 3 + k, k === lit ? (on[k] ?? off) : off);
    });
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  };
  setState(0);
  return { mesh, setState };
}

export function createLandmarks(p: Palette, iso: IsoCamera, buildings: readonly CityBuilding[], props: CityProps): Landmarks {
  const objects: THREE.Object3D[] = [];
  const billboards: Billboard[] = [];
  const animated: { board: Billboard; fps: number }[] = [];
  const add = (options: ConstructorParameters<typeof Billboard>[0], fps = 0) => {
    const board = new Billboard(options);
    billboards.push(board);
    objects.push(board.mesh);
    if (fps > 0) animated.push({ board, fps });
    return board;
  };

  objects.push(createObelisk(p), createStreetFurniture(props, buildings, p), createPlazaMonuments(props, p), createSubteEntrances(p));
  for (const { entrance: e } of SUBTE_STATIONS) {
    add({ canvas: art.subteSign(p), iso, x: e.x + SUBTE_HALF.x, y: 3.1, z: e.z + SUBTE_HALF.z, lit: false, castShadow: false, name: 'cartel-subte' });
  }
  const flagCanvas = art.argentineFlag(p);
  add(
    {
      canvas: flagCanvas,
      frames: 3,
      iso,
      x: props.plaza.flag.x,
      y: 11.4,
      z: props.plaza.flag.z,
      offsetRight: art.FLAG_FRAME.width / 16 / 2,
      lit: true,
      castShadow: true,
      name: 'bandera',
    },
    3,
  );
  const lamps = createLampLights(props, p);
  objects.push(...lamps.objects);
  const signals = createSignalLights(props, p);
  objects.push(signals.mesh);

  // Torre Reclee: ícono y nombre sobre el primer piso, a la altura de la vista.
  const torre = byLandmark(buildings, 'torre-reclee');
  const torreZ = (torre.z0 + torre.z1) / 2;
  const logo = art.recleeLogoBoard(p);
  const wordmark = art.recleeWordmark(p);
  // Uno al lado del otro sobre la marquesina: más arriba quedan fuera de cuadro desde la vereda.
  // Sin luz, como los demás carteles de marca: con luz se apagaban de noche.
  add({ canvas: logo, iso, x: torre.x1 + Billboard.wallClearance(logo), y: 5.2, z: torreZ + 5.5, lit: false, castShadow: false, name: 'logo-reclee' });
  add({ canvas: wordmark, iso, x: torre.x1 + Billboard.wallClearance(wordmark), y: 5.6, z: torreZ - 2, lit: false, castShadow: false, name: 'cartel-reclee' });

  // Mi Lavadero: cartel, auto adentro, lavador y espuma.
  const lavadero = byLandmark(buildings, 'lavadero');
  const lavaderoCanvas = art.lavaderoSign(p);
  add({ canvas: lavaderoCanvas, iso, x: lavadero.x1 + Billboard.wallClearance(lavaderoCanvas), y: FLOOR_HEIGHT + 0.2, z: (lavadero.z0 + lavadero.z1) / 2, lit: false, castShadow: false, name: 'cartel-lavadero' });
  const car = createCarModel(p, p.pink);
  const carMesh = new THREE.Mesh(car.geometry, car.material);
  // Contra el frente abierto: más adentro lo tapa la fachada del primer piso.
  const lavaderoZ = (lavadero.z0 + lavadero.z1) / 2;
  carMesh.position.set(lavadero.x1 - 1.7, 0, lavaderoZ - 2);
  carMesh.castShadow = true;
  carMesh.receiveShadow = true;
  carMesh.name = 'auto-lavadero';
  objects.push(carMesh);
  const washer = new CharacterSprite({
    sheet: art.washerSheet(p),
    columns: 2,
    rows: 1,
    frameWidth: 32,
    frameHeight: 48,
    palette: p,
    swap: { skin: p.coral, shirt: p.sky, hair: p.night, pants: p.violet },
    depthBias: 0.25,
  });
  const washerBase = new THREE.Vector3(lavadero.x1 - 1.5, 0, lavaderoZ + 2.8);
  iso.snapToPixelGrid(washerBase, washer.object.position);
  washer.setCameraYaw(iso.yawDeg);
  washer.object.name = 'lavador';
  objects.push(washer.object);
  add({ canvas: art.bubbles(p), frames: 3, iso, x: lavadero.x1 - 2, y: 1.4, z: lavaderoZ + 1.2, lit: false, castShadow: false, name: 'espuma' }, 4);

  // pip: el local con su cartel, su mascota y cajones.
  const palteria = byLandmark(buildings, 'palteria');
  const palteriaCanvas = art.palteriaSign(p);
  // El cartel asoma sobre la terraza: más abajo lo tapa la flecha de la zona.
  add({ canvas: palteriaCanvas, iso, x: palteria.x1 + Billboard.wallClearance(palteriaCanvas), y: FLOOR_HEIGHT - 0.2, z: (palteria.z0 + palteria.z1) / 2, lit: false, castShadow: false, name: 'cartel-palteria' });
  // La palta de pip con su racha, en la esquina de la terraza que da a la avenida: más
  // adentro o más cerca del edificio de 5 pisos de al lado, ese edificio la tapa.
  add({ canvas: art.pipMascot(p), iso, x: palteria.x1 - 2, y: FLOOR_HEIGHT, z: palteria.z0 + 2, lit: true, castShadow: true, name: 'palta' });
  // Joyería de Melisa Guevara y ferretería de DistriDonto: carteles sobre la planta baja.
  for (const [id, canvas, name] of [
    ['joyeria', art.joyeriaSign(p), 'cartel-joyeria'],
    ['ferreteria', art.ferreteriaSign(p), 'cartel-ferreteria'],
  ] as const) {
    const b = byLandmark(buildings, id);
    add({ canvas, iso, x: b.x1 + Billboard.wallClearance(canvas), y: FLOOR_HEIGHT + 0.2, z: (b.z0 + b.z1) / 2, lit: false, castShadow: false, name });
  }
  for (const [x, z] of props.avocadoCrates) add({ canvas: art.avocadoCrate(p), iso, x, y: 0, z, lit: true, castShadow: true, name: 'cajon-paltas' });

  // TocApp, Blue Hour y el taller: fachadas que miran a la calle transversal (+z).
  const tocapp = byLandmark(buildings, 'tocapp');
  const marquee = art.tocappMarquee(p);
  add({ canvas: marquee, iso, x: (tocapp.x0 + tocapp.x1) / 2 + 1.5, y: FLOOR_HEIGHT - 2.6, z: tocapp.z1 + Billboard.wallClearance(marquee), lit: false, castShadow: false, name: 'marquesina-tocapp' });
  const estudio = byLandmark(buildings, 'estudio');
  const neon = art.blueHourSign(p);
  add({ canvas: neon, iso, x: (estudio.x0 + estudio.x1) / 2, y: FLOOR_HEIGHT * 2, z: estudio.z1 + Billboard.wallClearance(neon), lit: false, castShadow: false, name: 'neon-blue-hour' });
  const camera = art.cameraIcon(p);
  add({ canvas: camera, iso, x: estudio.x1 - 2, y: FLOOR_HEIGHT - 1.5, z: estudio.z1 + Billboard.wallClearance(camera), lit: false, castShadow: false, name: 'camara' });
  const taller = byLandmark(buildings, 'taller');
  const tallerCanvas = art.tallerSign(p);
  add({ canvas: tallerCanvas, iso, x: (taller.x0 + taller.x1) / 2, y: FLOOR_HEIGHT - 0.4, z: taller.z1 + Billboard.wallClearance(tallerCanvas), lit: false, castShadow: false, name: 'cartel-taller' });

  // Calle
  rooftopAdSpots(buildings).forEach((ad, i) => {
    add({ canvas: art.rooftopAd(p, ad.text, i), iso, x: ad.x, y: ad.y + 2.4, z: ad.z, lit: false, castShadow: false, name: 'cartel-techo' });
  });
  add({ canvas: art.choriSign(p), iso, x: CHORI_CART.x, y: 3.6, z: CHORI_CART.z - 0.1, lit: true, castShadow: false, name: 'cartel-chori' });
  add({ canvas: art.smokePuffs(p), frames: 3, iso, x: CHORI_CART.x - 0.3, y: 1.6, z: CHORI_CART.z + 0.1, lit: true, castShadow: false, name: 'humo-chori' }, 3);
  objects.push(createMural(buildings, p));
  // El kiosco que no cierra nunca, frente a la plaza: neón que se ve desde el spawn.
  const kiosco = buildings.find((b) => b.front === '+x' && b.z0 === 136 && b.z1 === 150);
  if (kiosco) {
    const sign = art.kioscoSign(p);
    add({ canvas: sign, iso, x: kiosco.x1 + Billboard.wallClearance(sign), y: FLOOR_HEIGHT + 0.2, z: (kiosco.z0 + kiosco.z1) / 2, lit: false, castShadow: false, name: 'cartel-kiosco' });
  }

  add({ canvas: art.phoneBooth(p), iso, x: props.phoneBooth.x, y: 0, z: props.phoneBooth.z, lit: true, castShadow: true, name: 'cabina' });
  add({ canvas: art.newsstand(p), iso, x: props.newsstand.x, y: 0, z: props.newsstand.z, lit: true, castShadow: true, name: 'kiosco-diarios' });
  // El flamenco del semáforo vive en life.ts: a veces sale a dar una vuelta.

  let washerFrame = -1;
  return {
    objects,
    update(timeSeconds) {
      signals.setState(timeSeconds);
      for (const { board, fps } of animated) board.setFrame(Math.floor(timeSeconds * fps));
      const frame = Math.floor(timeSeconds * 3) % 2;
      if (frame !== washerFrame) {
        washer.setFrame(frame, 0);
        washerFrame = frame;
      }
    },
    setSunAzimuth(azimuthDeg) {
      for (const board of billboards) board.setSunAzimuth(azimuthDeg);
      washer.setSunAzimuth(azimuthDeg);
    },
    setNight(amount) {
      lamps.setNight(amount);
    },
    setView(view) {
      for (const board of billboards) board.setView(view);
      view.snapToPixelGrid(washerBase, washer.object.position);
      washer.setCameraYaw(view.yawDeg);
    },
  };
}

export { CROSS_STREETS };
