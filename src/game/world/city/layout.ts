import type { PaletteToken } from '@/game/core/palette';
import type { Rect } from '../collision';
import type { Zone } from '../zones';
import type { SignalPhase } from './signals';

/*
 * La ciudad de Vice Aires como datos puros (sin three ni DOM): la 9 de Julio con su
 * cantero central, veredas, locales de cada lado, cruces, la Plaza de la República
 * con el Obelisco, costanera y playa. Todo en unidades de mundo: el personaje mide
 * 3 u de alto y un piso de edificio 6 u.
 *
 * Orientación: con la vista inicial la cámara mira hacia -x/-z, así que la costa
 * (z chico) y el agua del oeste (x negativo) quedan arriba en pantalla.
 */

export const MAP = { minX: -40, minZ: -40, maxX: 140, maxZ: 290 } as const;
/** Unidades junto a un borde lejano del mapa en las que el mundo se desvanece contra el cielo. */
export const EDGE_FADE = 16;

export const TILE = {
  WATER: 0,
  SAND: 1,
  WET_SAND: 2,
  PROMENADE: 3,
  SIDEWALK: 4,
  ASPHALT: 5,
  DASH_Z: 6,
  CROSSWALK: 7,
  BUS_LANE: 8,
  PLAZA: 9,
  PLANTER: 10,
  BUILDING: 11,
  STOP_LINE: 12,
  STREET: 13,
  PAVER: 14,
  WATER_2: 16,
  WATER_3: 17,
  LAWN: 18,
  PLAZA_STONE: 19,
  CURB: 20,
  FLOWERS: 21,
  /** Senda peatonal sobre la vereda de una esquina: las franjas corren a lo largo de x. */
  CROSSWALK_X: 22,
  BOARDWALK: 23,
} as const;

export type TileId = (typeof TILE)[keyof typeof TILE];

/** Rectángulo [x0, x1) × [z0, z1) pintado con un tile. */
export interface Region {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  tile: TileId;
}

export const FLOOR_HEIGHT = 6;

// ── Avenida ─────────────────────────────────────────────────────────────────

export const AVENUE = {
  centerX: 70,
  westSidewalk: [44, 50],
  westRoad: [50, 65],
  /**
   * Carriles de colectivos junto a la vereda: en la vuelta de la costanera usan el
   * radio más grande. En el de adentro un colectivo de 15 u le pisaba la esquina a
   * los autos del carril vecino.
   */
  westBusLane: [50, 55],
  median: [65, 75],
  eastBusLane: [85, 90],
  eastRoad: [75, 90],
  eastSidewalk: [90, 96],
  /** Punta del cantero central y comienzo de la vuelta frente a la costanera. */
  medianTipZ: 44,
  turnaround: [22, 44],
  laneDashesX: [60, 80],
} as const;

export const CROSS_STREETS: readonly (readonly [number, number])[] = [
  [58, 66],
  [128, 136],
  [214, 222],
];

// ── Plaza de la República ───────────────────────────────────────────────────

/**
 * El cantero se abre en una isla ovalada alrededor del Obelisco y todo lo que está
 * afuera (calzadas y veredas) se corre `spread` unidades hacia los costados, con una
 * curva suave entre `cz - halfLength` y `cz + halfLength`. Los edificios de ese tramo
 * retroceden lo mismo. Pensado sobre la avenida recta: el piso, los carriles y los
 * recorridos se deforman con las mismas funciones.
 */
export const PLAZA = { centerX: AVENUE.centerX, cz: 160, halfLength: 22, spread: 6, curb: 0.25 } as const;
export const MEDIAN_HALF = (AVENUE.median[1] - AVENUE.median[0]) / 2;
/** Entre estas x se deforma el piso: de fachada a fachada, contando el retiro de los edificios. */
export const PLAZA_DEFORM_X: readonly [number, number] = [AVENUE.westSidewalk[0] - PLAZA.spread, AVENUE.eastSidewalk[1] + PLAZA.spread];
/** Tramos de las filas que retroceden: coinciden con cortes entre edificios. */
export const PLAZA_SETBACK_Z = { west: [136, 182], east: [136, 184] } as const;
/** Grilla propia de la isla, en coordenadas reales. */
export const PLAZA_GRID = { originX: 58, originZ: PLAZA.cz - PLAZA.halfLength, width: 24, depth: PLAZA.halfLength * 2 } as const;

/** 0 fuera de la plaza, 1 a la altura del Obelisco, con una curva de coseno entre medio. */
export function plazaBulge(z: number) {
  const t = (z - PLAZA.cz) / PLAZA.halfLength;
  return Math.abs(t) >= 1 ? 0 : 0.5 * (1 + Math.cos(Math.PI * t));
}

export const plazaShift = (z: number) => PLAZA.spread * plazaBulge(z);
export const islandHalfWidth = (z: number) => MEDIAN_HALF + plazaShift(z);

/** De la avenida recta al mundo, para calzadas y veredas: se corre hacia afuera frente a la plaza. */
export function avenueToWorldX(x: number, z: number) {
  const shift = plazaShift(z);
  if (shift === 0 || x < AVENUE.westSidewalk[0] || x > AVENUE.eastSidewalk[1]) return x;
  if (x > AVENUE.median[0] && x < AVENUE.median[1]) return x;
  return x < PLAZA.centerX ? x - shift : x + shift;
}

/** Tile de la isla en una celda (coordenadas del centro de la celda). */
export function plazaTileFor(x: number, z: number): TileId {
  const dx = x - PLAZA.centerX;
  const dz = z - PLAZA.cz;
  if (Math.hypot(dx, dz) < 4) return TILE.PAVER;
  if (Math.abs(dz) > 11.5) {
    // Césped en las dos puntas con un camino al medio y canteros de flores.
    if (Math.abs(dx) < 1.5) return TILE.PAVER;
    const hash = (Math.imul(Math.floor(x), 73856093) ^ Math.imul(Math.floor(z), 19349663)) >>> 0;
    return hash % 9 === 0 ? TILE.FLOWERS : TILE.LAWN;
  }
  return TILE.PLAZA_STONE;
}

/**
 * Obelisco de 20 u con la punta: a 360 px internos ocupa 262 px y entra entero en
 * pantalla desde el spawn. Base angosta para la proporción de obelisco.
 */
export const OBELISK = { x: PLAZA.centerX, z: PLAZA.cz, base: 3.5, top: 2.25, height: 17.5, tip: 2.5 } as const;

const inCrossStreet = (z0: number, z1: number, margin = 0) =>
  CROSS_STREETS.some(([s, e]) => z0 < e + margin && z1 > s - margin);

const inPlaza = (z0: number, z1: number, margin = 0) =>
  z0 < PLAZA.cz + PLAZA.halfLength + margin && z1 > PLAZA.cz - PLAZA.halfLength - margin;

const PLANTER_ZS = (() => {
  const zs: number[] = [];
  for (let z = 50; z < MAP.maxZ - EDGE_FADE; z += 20) {
    // Con 3 u de margen el cantero no pisa el paso de los peatones que cruzan la avenida.
    if (!inCrossStreet(z, z + 6, 3) && !inPlaza(z, z + 6, 2)) zs.push(z);
  }
  return zs;
})();

export function buildRegions(): Region[] {
  const [wsx0, wsx1] = AVENUE.westSidewalk;
  const [esx0, esx1] = AVENUE.eastSidewalk;
  const [wrx0, wrx1] = AVENUE.westRoad;
  const [erx0, erx1] = AVENUE.eastRoad;
  const [mx0, mx1] = AVENUE.median;
  const regions: Region[] = [
    // Agua al oeste y al norte, playa, costanera
    { x0: MAP.minX, z0: MAP.minZ, x1: 0, z1: MAP.maxZ, tile: TILE.WATER },
    { x0: 0, z0: MAP.minZ, x1: MAP.maxX, z1: 4, tile: TILE.WATER },
    { x0: 0, z0: 4, x1: MAP.maxX, z1: 6, tile: TILE.WET_SAND },
    { x0: 0, z0: 6, x1: MAP.maxX, z1: 14, tile: TILE.SAND },
    // Rambla de madera entre la arena y la costanera: la usa el skater.
    { x0: 0, z0: 14, x1: MAP.maxX, z1: 16, tile: TILE.BOARDWALK },
    { x0: 0, z0: 16, x1: MAP.maxX, z1: 22, tile: TILE.PROMENADE },
    { x0: 0, z0: 22, x1: 4, z1: MAP.maxZ, tile: TILE.PROMENADE },
    // Calles laterales
    { x0: 24, z0: 22, x1: 30, z1: MAP.maxZ, tile: TILE.STREET },
    { x0: 110, z0: 22, x1: 116, z1: MAP.maxZ, tile: TILE.STREET },
  ];
  for (const [zs, ze] of CROSS_STREETS) regions.push({ x0: 4, z0: zs, x1: MAP.maxX, z1: ze, tile: TILE.STREET });

  regions.push(
    // Veredas y calzadas de la 9 de Julio
    { x0: wsx0, z0: 22, x1: wsx1, z1: MAP.maxZ, tile: TILE.SIDEWALK },
    { x0: esx0, z0: 22, x1: esx1, z1: MAP.maxZ, tile: TILE.SIDEWALK },
    // Donde los edificios retroceden frente a la plaza la vereda sigue hasta la fachada.
    { x0: wsx0 - PLAZA.spread, z0: PLAZA_SETBACK_Z.west[0], x1: wsx0, z1: PLAZA_SETBACK_Z.west[1], tile: TILE.SIDEWALK },
    { x0: esx1, z0: PLAZA_SETBACK_Z.east[0], x1: esx1 + PLAZA.spread, z1: PLAZA_SETBACK_Z.east[1], tile: TILE.SIDEWALK },
    { x0: wrx0, z0: AVENUE.turnaround[0], x1: erx1, z1: MAP.maxZ, tile: TILE.ASPHALT },
    { x0: AVENUE.westBusLane[0], z0: AVENUE.medianTipZ, x1: AVENUE.westBusLane[1], z1: MAP.maxZ, tile: TILE.BUS_LANE },
    { x0: AVENUE.eastBusLane[0], z0: AVENUE.medianTipZ, x1: AVENUE.eastBusLane[1], z1: MAP.maxZ, tile: TILE.BUS_LANE },
    // Cantero central (frente a la plaza lo reemplaza la grilla de la isla)
    { x0: mx0, z0: AVENUE.medianTipZ, x1: mx1, z1: MAP.maxZ, tile: TILE.PLAZA },
  );
  for (const z of PLANTER_ZS) regions.push({ x0: 67, z0: z, x1: 73, z1: z + 6, tile: TILE.PLANTER });

  for (const [zs, ze] of CROSS_STREETS) {
    // El cruce corta la avenida: asfalto también en el cantero y en las veredas.
    regions.push({ x0: wrx0, z0: zs, x1: erx1, z1: ze, tile: TILE.ASPHALT });
    // Donde la vereda cruza la transversal: senda para los peatones, por acá pasan los autos.
    regions.push({ x0: wsx0, z0: zs, x1: wsx1, z1: ze, tile: TILE.CROSSWALK_X });
    regions.push({ x0: esx0, z0: zs, x1: esx1, z1: ze, tile: TILE.CROSSWALK_X });
    for (const [x0, x1] of [AVENUE.westRoad, AVENUE.eastRoad]) {
      regions.push({ x0, z0: zs - 4, x1, z1: zs, tile: TILE.CROSSWALK });
      regions.push({ x0, z0: ze, x1, z1: ze + 4, tile: TILE.CROSSWALK });
    }
    regions.push({ x0: wrx0, z0: zs - 5, x1: wrx1, z1: zs - 4, tile: TILE.STOP_LINE });
    regions.push({ x0: erx0, z0: ze + 4, x1: erx1, z1: ze + 5, tile: TILE.STOP_LINE });
  }
  return regions;
}

/** Filas de tile con línea de carril: una sí, una no, fuera de cruces y sendas. */
export function laneDashRows(): number[] {
  const rows: number[] = [];
  for (let z = AVENUE.medianTipZ; z < MAP.maxZ; z += 2) {
    if (!inCrossStreet(z, z + 1, 5)) rows.push(z);
  }
  return rows;
}

// ── Edificios ───────────────────────────────────────────────────────────────

export type UpperStyle = 'balcon' | 'deco' | 'liso';
export type GroundStyle = 'local' | 'puerta' | 'garage' | 'liso' | 'abierto';
/**
 * Cara con la fachada principal. Con la vista inicial solo se ven las caras +x y +z;
 * girando la cámara, todas.
 */
export type Facing = '+x' | '+z' | '-x' | '-z';
export type Landmark = 'torre-reclee' | 'lavadero' | 'palteria' | 'tocapp' | 'estudio' | 'taller' | 'joyeria' | 'ferreteria';

export interface CityBuilding {
  id: string;
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  floors: number;
  wall: PaletteToken;
  upper: UpperStyle;
  ground: GroundStyle;
  front: Facing;
  landmark?: Landmark;
  filler?: boolean;
}

type RowEntry = readonly [z0: number, z1: number, floors: number, wall: PaletteToken, upper: UpperStyle, ground: GroundStyle, extra?: { landmark?: Landmark; front?: Facing }];

function row(prefix: string, x0: number, x1: number, front: Facing, entries: readonly RowEntry[]): CityBuilding[] {
  return entries.map(([z0, z1, floors, wall, upper, ground, extra], i) => ({
    id: `${prefix}-${i}`,
    x0,
    z0,
    x1,
    z1,
    floors,
    wall,
    upper,
    ground,
    front: extra?.front ?? front,
    ...(extra?.landmark ? { landmark: extra.landmark } : {}),
  }));
}

/** Pseudoaleatorio determinista: la ciudad es siempre la misma. */
export function seeded(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

const BLOCK_SEGMENTS: readonly (readonly [number, number])[] = [
  [22, 58],
  [66, 128],
  [136, 214],
  [222, MAP.maxZ],
];

const FILLER_WALLS: readonly PaletteToken[] = ['peach', 'sand', 'coral', 'sky', 'cream', 'amber'];

/**
 * `lowAfterStreets`: el primer edificio de cada manzana después de un cruce es de una
 * planta, para no tapar las fachadas que miran a esa calle desde el otro lado.
 */
function fillerRow(
  prefix: string,
  x0: number,
  x1: number,
  minFloors: number,
  maxFloors: number,
  seed: number,
  { lowAfterStreets = false, front = '+x' }: { lowAfterStreets?: boolean; front?: Facing } = {},
) {
  const random = seeded(seed);
  const buildings: CityBuilding[] = [];
  BLOCK_SEGMENTS.forEach(([zs, ze], segment) => {
    let z = zs;
    while (z < ze) {
      const size = Math.min(ze - z, 12 + Math.floor(random() * 3) * 4);
      const floors = minFloors + Math.floor(random() * (maxFloors - minFloors + 1));
      buildings.push({
        id: `${prefix}-${buildings.length}`,
        x0,
        z0: z,
        x1,
        z1: z + size,
        floors: lowAfterStreets && segment > 0 && z === zs ? 1 : floors,
        wall: FILLER_WALLS[Math.floor(random() * FILLER_WALLS.length)] ?? 'peach',
        upper: random() < 0.5 ? 'balcon' : 'deco',
        ground: random() < 0.6 ? 'local' : 'puerta',
        front,
        filler: true,
      });
      z += size;
    }
  });
  return buildings;
}

/** Los edificios frente a la plaza retroceden lo mismo que se corren las veredas. */
function plazaSetback(b: CityBuilding): CityBuilding {
  const [ws, we] = PLAZA_SETBACK_Z.west;
  const [es, ee] = PLAZA_SETBACK_Z.east;
  if (b.x1 === AVENUE.westSidewalk[0] && b.z0 >= ws && b.z1 <= we) return { ...b, x1: b.x1 - PLAZA.spread };
  if (b.x0 === AVENUE.eastSidewalk[1] && b.z0 >= es && b.z1 <= ee) return { ...b, x0: b.x0 + PLAZA.spread };
  return b;
}

export function buildBuildings(): CityBuilding[] {
  const west = row('oeste', 30, 44, '+x', [
    [22, 38, 4, 'peach', 'balcon', 'local'],
    [38, 58, 5, 'sky', 'deco', 'local'],
    [66, 82, 3, 'coral', 'balcon', 'puerta'],
    [82, 96, 2, 'sand', 'liso', 'local'],
    [96, 108, 1, 'cream', 'liso', 'local', { landmark: 'palteria' }],
    [108, 128, 5, 'amber', 'deco', 'local'],
    [136, 150, 4, 'pink', 'balcon', 'local'],
    [150, 170, 8, 'cream', 'deco', 'local', { landmark: 'torre-reclee' }],
    [170, 182, 3, 'coral', 'balcon', 'puerta'],
    [182, 202, 2, 'sky', 'liso', 'abierto', { landmark: 'lavadero' }],
    [202, 214, 4, 'sky', 'balcon', 'local', { landmark: 'joyeria' }],
    [222, 246, 3, 'peach', 'balcon', 'local'],
    [246, 266, 5, 'coral', 'deco', 'local', { landmark: 'ferreteria' }],
    [266, 290, 4, 'sky', 'balcon', 'puerta'],
  ]);
  /*
   * Los locales comunes del lado este miran a la avenida (se ven girando la cámara).
   * Los lugares abren a los cruces, visibles con la vista inicial; la manzana siguiente
   * a cada cruce arranca con una planta baja, si no los tapa. El estudio tiene 3 pisos
   * para no tapar la cabina de la costanera.
   */
  const east = row('este', 96, 110, '-x', [
    [22, 40, 3, 'sky', 'balcon', 'local'],
    [40, 58, 3, 'sky', 'deco', 'local', { landmark: 'estudio', front: '+z' }],
    [66, 84, 1, 'amber', 'liso', 'local'],
    [84, 100, 2, 'coral', 'liso', 'local'],
    [100, 112, 3, 'peach', 'balcon', 'puerta'],
    [112, 128, 2, 'pink', 'liso', 'local', { landmark: 'tocapp', front: '+z' }],
    [136, 152, 1, 'sand', 'liso', 'local'],
    [152, 166, 3, 'sky', 'balcon', 'puerta'],
    [166, 184, 3, 'coral', 'deco', 'local'],
    [184, 198, 2, 'amber', 'liso', 'local'],
    [198, 214, 1, 'line', 'liso', 'garage', { landmark: 'taller', front: '+z' }],
    [222, 234, 1, 'cream', 'liso', 'local'],
    [234, 250, 3, 'peach', 'balcon', 'local'],
    [250, 270, 2, 'sand', 'liso', 'local'],
    [270, 290, 4, 'cream', 'deco', 'local'],
  ]);
  return [
    ...fillerRow('relleno-oeste', 4, 24, 3, 6, 7),
    ...west.map(plazaSetback),
    ...east.map(plazaSetback),
    ...fillerRow('relleno-este', 116, 140, 2, 3, 11, { lowAfterStreets: true, front: '-x' }),
  ];
}

// ── Props ───────────────────────────────────────────────────────────────────

export interface TrafficLightProp {
  x: number;
  z: number;
  flamingo: boolean;
  /** Para quién es: los que andan por la avenida o los de la transversal. */
  phase: SignalPhase;
  intersection: number;
}

export type BusStopSide = 'west' | 'east';

/** Paradas de colectivo sobre el carril del cordón, lejos de faroles, palmeras y cruces. */
export const BUS_STOPS: readonly { side: BusStopSide; z: number }[] = [
  { side: 'west', z: 90 },
  { side: 'west', z: 234 },
  { side: 'east', z: 112 },
  { side: 'east', z: 200 },
];

export const busStopX = (side: BusStopSide) => (side === 'west' ? 49.5 : 90.5);

export interface CityProps {
  palms: readonly (readonly [number, number])[];
  lamps: readonly (readonly [number, number])[];
  benches: readonly { x: number; z: number; along: 'x' | 'z' }[];
  trafficLights: readonly TrafficLightProp[];
  busStops: readonly { x: number; z: number; side: BusStopSide }[];
  newsstand: { x: number; z: number };
  phoneBooth: { x: number; z: number };
  avocadoCrates: readonly (readonly [number, number])[];
  /** Plaza de la República: letras de plantas "BA" y el mástil con la bandera. */
  plaza: {
    letters: { x: number; z: number; pixel: number };
    flag: { x: number; z: number };
  };
}

/**
 * Letras "BA": cada píxel de la fuente de 5×7 es un cubo de seto. La fila corre en
 * diagonal y mira hacia +x/+z, de frente a la cámara inicial: se leen derechas.
 */
export const BA_LETTERS = { x: 69, z: 175, pixel: 0.8, gap: 1, angle: Math.PI / 4 } as const;

/** La colisión de las letras: cuadrados a lo largo de la diagonal (una sola caja taparía media plaza). */
export function lettersRects(): Rect[] {
  const width = 5 * BA_LETTERS.pixel * 2 + BA_LETTERS.gap;
  const rects: Rect[] = [];
  for (let t = -width / 2 + 0.5; t <= width / 2 - 0.5 + 1e-6; t += 1) {
    const x = BA_LETTERS.x + t * Math.cos(BA_LETTERS.angle);
    const z = BA_LETTERS.z - t * Math.sin(BA_LETTERS.angle);
    rects.push({ minX: x - 0.6, maxX: x + 0.6, minZ: z - 0.6, maxZ: z + 0.6 });
  }
  return rects;
}

/*
 * La colisión es una grilla de 1 u: un obstáculo bloquea las celdas enteras que toca.
 * Los props van centrados en su celda (coordenadas .5) y los recorridos de peatones
 * pasan por celdas vecinas libres. Lo que está en las veredas se corre con la plaza.
 */
export function buildProps(): CityProps {
  const palms: [number, number][] = [];
  const lamps: [number, number][] = [];
  // Frente a los locales del lado oeste no van palmeras ni faroles: taparían los carteles.
  const westFronts = buildBuildings().filter((b) => b.landmark && b.front === '+x');
  const inFrontOfLandmark = (z: number) => westFronts.some((b) => z > b.z0 - 1 && z < b.z1 + 1);
  // Corridos con la plaza pero centrados en su celda: si no, un farol toca dos celdas y
  // corta el recorrido de los peatones que pasa al lado.
  const sidewalk = (x: number, z: number): [number, number] => [Math.floor(avenueToWorldX(x, z)) + 0.5, z];

  for (const z of PLANTER_ZS) palms.push([68.5, z + 3.5], [71.5, z + 2.5]);
  for (let x = 8.5; x < 138; x += 16) palms.push([x, 11.5]);
  for (let z = 36.5; z < MAP.maxZ - EDGE_FADE; z += 24) {
    if (inCrossStreet(z - 1, z + 1, 6)) continue;
    palms.push(sidewalk(90.5, z));
    if (!inFrontOfLandmark(z)) palms.push(sidewalk(49.5, z));
  }
  for (let z = 26.5; z < MAP.maxZ - EDGE_FADE; z += 24) {
    if (inCrossStreet(z - 1, z + 1, 6)) continue;
    lamps.push(sidewalk(90.5, z));
    if (!inFrontOfLandmark(z)) lamps.push(sidewalk(49.5, z));
  }
  for (const z of PLANTER_ZS) {
    const lz = z + 13.5;
    if (!inCrossStreet(lz - 1, lz + 1, 2) && !inPlaza(lz - 1, lz + 1, 2)) lamps.push([70.5, lz]);
  }
  // Faroles altos de la plaza, en las cuatro esquinas del paseo alrededor del Obelisco.
  lamps.push([62.5, 151.5], [77.5, 151.5], [62.5, 168.5], [77.5, 168.5]);
  for (let x = 12.5; x < 138; x += 16) lamps.push([x, 16.5]);

  const trafficLights: TrafficLightProp[] = [];
  CROSS_STREETS.forEach(([zs, ze], i) => {
    trafficLights.push(
      { x: sidewalk(49.5, zs - 1.5)[0], z: zs - 1.5, flamingo: i === 1, phase: 'avenida', intersection: i },
      { x: sidewalk(90.5, ze + 1.5)[0], z: ze + 1.5, flamingo: false, phase: 'avenida', intersection: i },
    );
  });
  // Las transversales con tránsito: un semáforo en la esquina antes de cruzar la avenida.
  for (const stop of TRAFFIC.cross.stops) {
    const [zs, ze] = CROSS_STREETS[stop.intersection] ?? [0, 0];
    trafficLights.push(
      stop.towardsPositiveX
        ? { x: AVENUE.westSidewalk[0] + 0.5, z: zs - 0.5, flamingo: false, phase: 'transversal', intersection: stop.intersection }
        : { x: AVENUE.eastSidewalk[1] - 0.5, z: ze + 0.5, flamingo: false, phase: 'transversal', intersection: stop.intersection },
    );
  }

  const benches: { x: number; z: number; along: 'x' | 'z' }[] = [];
  for (let x = 20; x < 136; x += 24) if (x < 40 || x > 100) benches.push({ x, z: 21.5, along: 'x' });
  benches.push({ x: 65.5, z: 163, along: 'z' }, { x: 74.5, z: 163, along: 'z' });

  return {
    palms,
    lamps,
    benches,
    trafficLights,
    busStops: BUS_STOPS.map((stop) => ({ x: busStopX(stop.side), z: stop.z, side: stop.side })),
    newsstand: { x: 72, z: 154 },
    phoneBooth: { x: 74, z: 21.5 },
    avocadoCrates: [
      [44.5, 99.5],
      [44.5, 104.5],
    ],
    plaza: {
      letters: { x: BA_LETTERS.x, z: BA_LETTERS.z, pixel: BA_LETTERS.pixel },
      // Detrás de las letras (más lejos de la cámara), así el mástil no las tapa.
      flag: { x: 65.5, z: 172.5 },
    },
  };
}

// ── Zonas, spawn, tránsito y peatones ───────────────────────────────────────

export const CITY_ZONES: readonly Zone[] = [
  { ubicacion: 'obelisco', x: 70, z: 167 },
  // Frente a la Torre, que retrocede con la plaza: 3 u delante de la fachada.
  { ubicacion: 'torre-reclee', x: AVENUE.westSidewalk[0] - PLAZA.spread + 3, z: 160 },
  { ubicacion: 'palteria', x: 47, z: 102 },
  { ubicacion: 'lavadero', x: 47, z: 192 },
  { ubicacion: 'estudio-foto', x: 103, z: 61 },
  { ubicacion: 'marquesina', x: 103, z: 131 },
  { ubicacion: 'taller', x: 103, z: 217 },
  { ubicacion: 'cabina', x: 70, z: 19 },
  { ubicacion: 'joyeria', x: 47, z: 208 },
  { ubicacion: 'ferreteria', x: 47, z: 256 },
];

/** En la plaza, al noroeste del Obelisco: entra entero en pantalla, apenas a la izquierda del centro. */
export const CITY_SPAWN = { x: 66.5, z: 149.5 } as const;

/** `moto` y `bici`: repartidores con la mochila cuadrada roja, más de noche. */
export type VehicleKind = 'auto' | 'colectivo' | 'moto' | 'bici';

export interface TrafficLane {
  westX: number;
  eastX: number;
  kind: VehicleKind;
  count: number;
  speed: number;
  /** Repartidores en moto repartidos entre los vehículos del carril. */
  riders?: number;
}

export const TRAFFIC = {
  zStart: AVENUE.medianTipZ,
  /** El giro de abajo queda entero fuera del mapa: la cámara nunca lo muestra. */
  zEnd: MAP.maxZ + 2,
  lanes: [
    { westX: 52.5, eastX: 87.5, kind: 'colectivo', count: 6, speed: 7 },
    { westX: 57.5, eastX: 82.5, kind: 'auto', count: 11, speed: 8, riders: 2 },
    { westX: 62.5, eastX: 77.5, kind: 'auto', count: 13, speed: 9, riders: 2 },
  ] satisfies TrafficLane[],
  /** Semáforos: la trompa de un vehículo no pasa estas líneas en rojo. */
  lights: CROSS_STREETS.map(([zs, ze], i) => ({ stopNorthbound: zs - 5.2, stopSouthbound: ze + 5.2, offset: i * 6 })),
  /**
   * Circuito de mano única por las transversales A y C y las dos calles laterales:
   * cruza la avenida dos veces. La trompa espera en la esquina antes de la vereda.
   * Los carriles van del lado de enfrente de las fachadas que miran a la calle (+z):
   * quien entra al estudio o al taller no le corta el paso a nadie.
   */
  cross: {
    count: 5,
    speed: 7,
    /** Repartidores en bici por las transversales. */
    riders: 2,
    path: { northZ: 64, southZ: 220, westX: 27, eastX: 113 },
    stops: [
      { x: AVENUE.westSidewalk[0] - 1, towardsPositiveX: true, intersection: 0 },
      { x: AVENUE.eastSidewalk[1] + 1, towardsPositiveX: false, intersection: 2 },
    ],
  },
} as const;

/**
 * `dogs`: el primero de la vuelta pasea esa cantidad de perros. `speed` fija la
 * velocidad de todos; con `skater` van en tabla.
 */
export type PedestrianRoute =
  | { kind: 'rect'; x0: number; z0: number; x1: number; z1: number; count: number; dogs?: number; speed?: number; skater?: boolean }
  | { kind: 'ellipse'; cx: number; cz: number; rx: number; rz: number; count: number; dogs?: number }
  /** Cruzan la avenida por las sendas de un cruce y vuelven por la otra, esperando en los cordones. */
  | { kind: 'crossing'; x0: number; x1: number; zNorth: number; zSouth: number; intersection: number; count: number };

export const PEDESTRIAN_ROUTES: readonly PedestrianRoute[] = [
  { kind: 'rect', x0: 46, z0: 24, x1: 48, z1: 268, count: 7 },
  { kind: 'rect', x0: 92, z0: 24, x1: 94, z1: 268, count: 6, dogs: 1 },
  { kind: 'rect', x0: 66, z0: 46, x1: 74, z1: 134, count: 2 },
  { kind: 'rect', x0: 66, z0: 186, x1: 74, z1: 268, count: 2 },
  { kind: 'rect', x0: 6, z0: 18, x1: 136, z1: 20, count: 4, dogs: 2 },
  // Skater ida y vuelta por la rambla.
  { kind: 'rect', x0: 6, z0: 14.6, x1: 134, z1: 15.4, count: 1, speed: 6, skater: true },
  // El paseo alrededor del Obelisco.
  { kind: 'ellipse', cx: PLAZA.centerX, cz: PLAZA.cz, rx: 8, rz: 10, count: 5, dogs: 1 },
  // Cruzan la avenida en A y en C (sobre las sendas, esquivando los postes de los semáforos).
  { kind: 'crossing', x0: 46, x1: 94, zNorth: 55.5, zSouth: 68.5, intersection: 0, count: 3 },
  { kind: 'crossing', x0: 46, x1: 94, zNorth: 211.5, zSouth: 224.5, intersection: 2, count: 3 },
];

/**
 * Vida suelta por la ciudad: bandadas de palomas (plaza, vereda frente a la Torre y
 * playa), el guía del spawn, el gato de un techo, la pareja de tango y la vuelta del
 * flamenco alrededor del Obelisco.
 */
export const CITY_LIFE = {
  flocks: [
    { x: 66.5, z: 142, radius: 1.4, count: 7 },
    { x: 40.5, z: 146, radius: 1.5, count: 5 },
    { x: 30, z: 12, radius: 2.5, count: 6 },
  ],
  guide: { x: 63.5, z: 148.5 },
  // En el borde del techo bajo que da a la calle de TocApp: ningún edificio lo tapa y
  // desde la zona de TocApp se ve al costado, no encima del jugador.
  cat: { x: 102.8, y: FLOOR_HEIGHT, z: 137 },
  tango: { x: 74.5, z: 149.5 },
  flamingoFlight: { cx: OBELISK.x, cz: OBELISK.z, radius: 18, height: 16 },
} as const;

/**
 * Costanera: sombrillas (dos colores por sombrilla), la torre de guardavidas, un
 * pescador en el borde oeste y gente tomando sol. Lejos de palmeras, faroles y bancos.
 */
export const BEACH = {
  umbrellas: [
    { x: 16.5, z: 9.5, colors: ['pink', 'cream'] },
    { x: 33.5, z: 8.5, colors: ['teal', 'cream'] },
    { x: 50.5, z: 10, colors: ['amber', 'coral'] },
    { x: 93, z: 9, colors: ['sky', 'cream'] },
    { x: 110, z: 10, colors: ['pink', 'amber'] },
    { x: 124.5, z: 8.5, colors: ['teal', 'pink'] },
  ],
  tower: { x: 64, z: 9 },
  fisherman: { x: 1.5, z: 96 },
  people: [
    { x: 18.5, z: 11.5, facing: 'up' },
    { x: 35.5, z: 10.5, facing: 'left' },
    { x: 95, z: 11, facing: 'up' },
    { x: 112, z: 12, facing: 'right' },
  ],
} as const satisfies {
  umbrellas: readonly { x: number; z: number; colors: readonly [PaletteToken, PaletteToken] }[];
  tower: { x: number; z: number };
  fisherman: { x: number; z: number };
  people: readonly { x: number; z: number; facing: 'up' | 'down' | 'left' | 'right' }[];
};

/** Carrito de choripán en la punta norte de la plaza (junto al spawn), con su parrillero. */
export const CHORI_CART = { x: 72.5, z: 144.5 } as const;

/** Carteles en los techos del relleno del este: se ven por arriba de la fila de la avenida. */
export const ROOFTOP_ADS = [
  { z: 92, text: 'FM VICE 98.3' },
  { z: 190, text: 'HELADOS MIAMI' },
  { z: 255, text: 'CAFÉ CORTADO' },
] as const;

/** Lo que dice el guía, de a dos renglones por globo. */
export const GUIDE_PAGES: readonly (readonly [string, string])[] = [
  ['¡HOLA! SOY TITO,', 'EL GUÍA DE VICE AIRES.'],
  ['CAMINÁ CON LAS FLECHAS', 'O CON EL JOYSTICK.'],
  ['CADA LUGAR CUENTA ALGO', 'DEL PORTFOLIO DE FER.'],
  ['PARATE EN EL CÍRCULO', 'Y TOCÁ E PARA ENTRAR.'],
  ['M ABRE EL MAPA', 'Y R GIRA LA CÁMARA.'],
  ['VISITÁ LOS 8 LUGARES', 'Y DESBLOQUEÁS EL CV.'],
];

/** Textos de los carteles de la ciudad (la fuente pixel tiene que poder dibujarlos). */
export const SIGN_TEXTS = ['reclee', 'LAVADERO', 'PIP', 'pip', 'TOCAPP', 'BLUE HOUR', 'TALLER', 'DIARIOS', 'TELÉFONO', 'BA', 'JOYERÍA', 'MELISA GUEVARA', 'Donto', 'DISTRIBUIDORA', 'tocapp', 'MI LAVADERO'] as const;
