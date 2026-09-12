import type { Rect } from '../collision';
import { BUS_STOPS, busStopX } from './layout';

/*
 * Transporte para moverse rápido por Vice Aires: las cuatro paradas del colectivo y tres
 * bocas de subte. Parado junto a una, E abre el viaje; al llegar, el jugador aparece en
 * el punto de la parada de destino. Lógica pura, testeada en transit.test.ts.
 */

export type TransitKind = 'colectivo' | 'subte';

export interface TransitStop {
  id: string;
  kind: TransitKind;
  nombre: string;
  /** Dónde se para el jugador para tomarlo y dónde aparece al llegar. */
  x: number;
  z: number;
}

/** Cada parada lleva el nombre del lugar que tiene cerca, en el orden de BUS_STOPS. */
const BUS_NAMES = ['Pip', 'Joyería', 'TocApp', 'Taller'] as const;

export interface SubteStation {
  id: string;
  nombre: string;
  /** Centro de la boca: 2 u de ancho en x y 3 de largo en z, con la escalera bajando hacia +z. */
  entrance: { x: number; z: number };
}

export const SUBTE_STATIONS: readonly SubteStation[] = [
  // Del lado oeste del Obelisco, adentro del paseo de la gente: del lado este quedaba sobre el cordón.
  { id: 'subte-obelisco', nombre: 'Obelisco', entrance: { x: 66.5, z: 157.5 } },
  // En la arena, entre la rambla del skater y el mar: sobre el paseo cortaba el recorrido de la gente.
  { id: 'subte-costanera', nombre: 'Costanera', entrance: { x: 99.5, z: 12 } },
  // En la vereda oeste, pasando la ferretería: en el cantero central quedaba en medio de la avenida.
  { id: 'subte-sur', nombre: 'Independencia', entrance: { x: 47.5, z: 271 } },
];

export const SUBTE_HALF = { x: 1, z: 1.5 } as const;

export const subteRect = (station: SubteStation): Rect => ({
  minX: station.entrance.x - SUBTE_HALF.x,
  maxX: station.entrance.x + SUBTE_HALF.x,
  minZ: station.entrance.z - SUBTE_HALF.z,
  maxZ: station.entrance.z + SUBTE_HALF.z,
});

export const TRANSIT_STOPS: readonly TransitStop[] = [
  ...BUS_STOPS.map((stop, i): TransitStop => ({
    id: `colectivo-${i}`,
    kind: 'colectivo',
    nombre: `Parada ${BUS_NAMES[i] ?? i + 1}`,
    // En la vereda, al lado del refugio.
    x: stop.side === 'west' ? busStopX('west') - 2 : busStopX('east') + 2,
    z: stop.z + 4,
  })),
  ...SUBTE_STATIONS.map(
    (station): TransitStop => ({
      id: station.id,
      kind: 'subte',
      nombre: `Estación ${station.nombre}`,
      x: station.entrance.x - SUBTE_HALF.x - 1,
      z: station.entrance.z,
    }),
  ),
];

/** A esta distancia del punto de la parada aparece "E · Tomar el colectivo". */
export const TRANSIT_RADIUS = 2;

export function transitAt(x: number, z: number): TransitStop | null {
  let nearest: TransitStop | null = null;
  let best = TRANSIT_RADIUS;
  for (const stop of TRANSIT_STOPS) {
    const d = Math.hypot(stop.x - x, stop.z - z);
    if (d < best) {
      best = d;
      nearest = stop;
    }
  }
  return nearest;
}

export const transitById = (id: string) => TRANSIT_STOPS.find((stop) => stop.id === id) ?? null;

/** Adónde se puede ir desde una parada: las otras del mismo transporte. */
export const destinationsFrom = (id: string) => {
  const from = transitById(id);
  return from ? TRANSIT_STOPS.filter((stop) => stop.kind === from.kind && stop.id !== id) : [];
};
