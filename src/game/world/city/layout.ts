import type { PaletteToken } from '@/game/core/palette';
import type { Zone } from '../zones';

/*
 * La ciudad de Vice Aires como datos puros (sin three ni DOM): la 9 de Julio con su
 * cantero central, veredas, locales de cada lado, cruces, costanera y playa. Todo
 * en unidades de mundo: el personaje mide 3,7 u de alto y un piso de edificio 6 u.
 *
 * Orientación: la cámara mira hacia -x/-z, así que la costa (z chico) y el agua
 * del oeste (x negativo) quedan arriba en pantalla.
 */

export const MAP = { minX: -40, minZ: -40, maxX: 140, maxZ: 250 } as const;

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

/**
 * 20 u con la punta: a 360 px internos ocupa 262 px, así entra entero en pantalla
 * desde el spawn. Base angosta para la proporción de obelisco.
 */
export const OBELISK = { x: 70, z: 160, base: 3.5, top: 2.25, height: 17.5, tip: 2.5 } as const;
export const OBELISK_PLAZA: readonly [number, number] = [150, 172];

const inCrossStreet = (z0: number, z1: number, margin = 0) =>
  CROSS_STREETS.some(([s, e]) => z0 < e + margin && z1 > s - margin);

const PLANTER_ZS = (() => {
  const zs: number[] = [];
  for (let z = 50; z < 246; z += 20) {
    const overlapsPlaza = z < OBELISK_PLAZA[1] && z + 6 > OBELISK_PLAZA[0];
    if (!inCrossStreet(z, z + 6, 2) && !overlapsPlaza) zs.push(z);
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
    { x0: 0, z0: 6, x1: MAP.maxX, z1: 16, tile: TILE.SAND },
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
    { x0: wrx0, z0: AVENUE.turnaround[0], x1: erx1, z1: MAP.maxZ, tile: TILE.ASPHALT },
    { x0: AVENUE.westBusLane[0], z0: AVENUE.medianTipZ, x1: AVENUE.westBusLane[1], z1: MAP.maxZ, tile: TILE.BUS_LANE },
    { x0: AVENUE.eastBusLane[0], z0: AVENUE.medianTipZ, x1: AVENUE.eastBusLane[1], z1: MAP.maxZ, tile: TILE.BUS_LANE },
    // Cantero central y plaza del Obelisco
    { x0: mx0, z0: AVENUE.medianTipZ, x1: mx1, z1: MAP.maxZ, tile: TILE.PLAZA },
    { x0: mx0, z0: OBELISK_PLAZA[0], x1: mx1, z1: OBELISK_PLAZA[1], tile: TILE.PAVER },
  );
  for (const z of PLANTER_ZS) regions.push({ x0: 67, z0: z, x1: 73, z1: z + 6, tile: TILE.PLANTER });

  for (const [zs, ze] of CROSS_STREETS) {
    // El cruce corta la avenida: asfalto también en el cantero y en las veredas.
    regions.push({ x0: wrx0, z0: zs, x1: erx1, z1: ze, tile: TILE.ASPHALT });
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
export type Landmark = 'torre-reclee' | 'lavadero' | 'palteria' | 'tocapp' | 'estudio' | 'taller';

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
  [222, 250],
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
    [202, 214, 4, 'sky', 'balcon', 'local'],
    [222, 250, 3, 'peach', 'balcon', 'local'],
  ]);
  /*
   * Los locales comunes del lado este miran a la avenida (se ven girando la cámara).
   * Los lugares abren a los cruces, visibles con la vista inicial; la manzana siguiente
   * a cada cruce arranca con una planta baja, si no los tapa. El estudio tiene 3 pisos
   * para no tapar la cabina de la costanera.
   */
  const east = row('este', 96, 110, '-x', [
    [22, 40, 3, 'sky', 'balcon', 'local'],
    [40, 58, 3, 'violet', 'deco', 'local', { landmark: 'estudio', front: '+z' }],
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
  ]);
  return [...fillerRow('relleno-oeste', 4, 24, 3, 6, 7), ...west, ...east, ...fillerRow('relleno-este', 116, 140, 2, 3, 11, { lowAfterStreets: true, front: '-x' })];
}

// ── Props ───────────────────────────────────────────────────────────────────

export interface CityProps {
  palms: readonly (readonly [number, number])[];
  lamps: readonly (readonly [number, number])[];
  benches: readonly { x: number; z: number; along: 'x' | 'z' }[];
  trafficLights: readonly { x: number; z: number; flamingo: boolean }[];
  newsstand: { x: number; z: number };
  phoneBooth: { x: number; z: number };
  avocadoCrates: readonly (readonly [number, number])[];
}

/*
 * La colisión es una grilla de 1 u: un obstáculo bloquea las celdas enteras que toca.
 * Los props van centrados en su celda (coordenadas .5) y los recorridos de peatones
 * pasan por celdas vecinas libres.
 */
export function buildProps(): CityProps {
  const palms: [number, number][] = [];
  const lamps: [number, number][] = [];
  // Frente a los locales del lado oeste no van palmeras ni faroles: taparían los carteles.
  const westFronts = buildBuildings().filter((b) => b.landmark && b.front === '+x');
  const inFrontOfLandmark = (z: number) => westFronts.some((b) => z > b.z0 - 1 && z < b.z1 + 1);
  for (const z of PLANTER_ZS) palms.push([68.5, z + 3.5], [71.5, z + 2.5]);
  palms.push([67.5, 152.5], [72.5, 152.5], [67.5, 169.5], [72.5, 169.5]);
  for (let x = 8.5; x < 138; x += 16) palms.push([x, 11.5]);
  for (let z = 36.5; z < 248; z += 24) {
    if (inCrossStreet(z - 1, z + 1, 6)) continue;
    palms.push([90.5, z]);
    if (!inFrontOfLandmark(z)) palms.push([49.5, z]);
  }
  for (let z = 26.5; z < 248; z += 24) {
    if (inCrossStreet(z - 1, z + 1, 6)) continue;
    lamps.push([90.5, z]);
    if (!inFrontOfLandmark(z)) lamps.push([49.5, z]);
  }
  for (const z of PLANTER_ZS) {
    const lz = z + 13.5;
    if (!inCrossStreet(lz - 1, lz + 1, 2) && !(lz > OBELISK_PLAZA[0] - 2 && lz < OBELISK_PLAZA[1] + 2)) lamps.push([70.5, lz]);
  }
  for (let x = 12.5; x < 138; x += 16) lamps.push([x, 16.5]);

  const trafficLights: { x: number; z: number; flamingo: boolean }[] = [];
  CROSS_STREETS.forEach(([zs, ze], i) => {
    trafficLights.push({ x: 49.5, z: zs - 1.5, flamingo: i === 1 }, { x: 90.5, z: ze + 1.5, flamingo: false });
  });

  const benches: { x: number; z: number; along: 'x' | 'z' }[] = [];
  for (let x = 20; x < 136; x += 24) if (x < 40 || x > 100) benches.push({ x, z: 21.5, along: 'x' });
  benches.push({ x: 66.5, z: 156, along: 'z' }, { x: 73.5, z: 156, along: 'z' });

  return {
    palms,
    lamps,
    benches,
    trafficLights,
    newsstand: { x: 70, z: 153 },
    phoneBooth: { x: 74, z: 21.5 },
    avocadoCrates: [
      [44.5, 99.5],
      [44.5, 104.5],
    ],
  };
}

// ── Zonas, spawn, tránsito y peatones ───────────────────────────────────────

export const CITY_ZONES: readonly Zone[] = [
  { ubicacion: 'obelisco', x: 70, z: 167 },
  { ubicacion: 'torre-reclee', x: 47, z: 160 },
  { ubicacion: 'palteria', x: 47, z: 102 },
  { ubicacion: 'lavadero', x: 47, z: 192 },
  { ubicacion: 'estudio-foto', x: 103, z: 61 },
  { ubicacion: 'marquesina', x: 103, z: 131 },
  { ubicacion: 'taller', x: 103, z: 217 },
  { ubicacion: 'cabina', x: 70, z: 19 },
];

/** En el cantero, al noroeste del Obelisco: entra entero en pantalla, apenas a la izquierda del centro. */
export const CITY_SPAWN = { x: 66.5, z: 149.5 } as const;

export type VehicleKind = 'auto' | 'colectivo';

export interface TrafficLane {
  westX: number;
  eastX: number;
  kind: VehicleKind;
  count: number;
  speed: number;
}

export const TRAFFIC = {
  zStart: AVENUE.medianTipZ,
  /** El giro de abajo queda entero fuera del mapa: la cámara nunca lo muestra. */
  zEnd: MAP.maxZ + 2,
  lanes: [
    { westX: 52.5, eastX: 87.5, kind: 'colectivo', count: 5, speed: 7 },
    { westX: 57.5, eastX: 82.5, kind: 'auto', count: 10, speed: 8 },
    { westX: 62.5, eastX: 77.5, kind: 'auto', count: 12, speed: 9 },
  ] satisfies TrafficLane[],
  /** Semáforos: la trompa de un vehículo no pasa estas líneas en rojo. */
  lights: CROSS_STREETS.map(([zs, ze], i) => ({ stopNorthbound: zs - 5.2, stopSouthbound: ze + 5.2, offset: i * 6 })),
} as const;

export interface PedestrianRoute {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  count: number;
}

export const PEDESTRIAN_ROUTES: readonly PedestrianRoute[] = [
  { x0: 46, z0: 24, x1: 48, z1: 248, count: 6 },
  { x0: 92, z0: 24, x1: 94, z1: 248, count: 5 },
  { x0: 66, z0: 46, x1: 74, z1: 148, count: 2 },
  { x0: 66, z0: 174, x1: 74, z1: 248, count: 2 },
  { x0: 6, z0: 18, x1: 136, z1: 20, count: 4 },
];

/** Textos de los carteles de la ciudad (la fuente pixel tiene que poder dibujarlos). */
export const SIGN_TEXTS = ['reclee', 'LAVADERO', 'PALTERÍA', 'pip', 'TOCAPP', 'BLUE HOUR', 'TALLER', 'DIARIOS', 'TELÉFONO'] as const;
