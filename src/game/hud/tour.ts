import type { ContenidoData } from '@/lib/contenido';

/** Orden del recorrido rápido: el mismo de las fichas. */
export const ordenRecorrido = (contenido: ContenidoData) => [...contenido.lugares].sort((a, b) => a.orden - b.orden).map((l) => l.ubicacion);

/** Segundos que el recorrido se queda en cada lugar si nadie toca nada. */
export const SEGUNDOS_POR_LUGAR = 7;

/** Duración del viaje en colectivo o subte, y cuándo cambia de lugar el jugador (tapado). */
export const VIAJE_MS = 1600;
export const VIAJE_CAMBIO_MS = 750;
