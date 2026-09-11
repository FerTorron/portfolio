import { createStore } from 'zustand/vanilla';
import { PALETTE_TOKENS, type PaletteToken } from '@/game/core/palette';
import { UBICACIONES, type Ubicacion } from '@/lib/ubicaciones';

/*
 * Estado compartido entre el motor y la UI de React. Solo lo que la UI necesita
 * mostrar: nada que cambie cada frame (la posición del jugador no vive acá).
 * Los lugares visitados y el personaje se guardan en localStorage.
 */

/** Colores del personaje como tokens de la paleta: si un token cambia, el guardado sigue valiendo. */
export interface Personaje {
  skin: PaletteToken;
  shirt: PaletteToken;
  hair: PaletteToken;
}

export const PERSONAJE_POR_DEFECTO: Personaje = { skin: 'peach', shirt: 'pink', hair: 'line' };

const VISITADAS_KEY = 'vice-aires:visitadas';
const PERSONAJE_KEY = 'vice-aires:personaje';
const SONIDO_KEY = 'vice-aires:sonido';

export interface GameState {
  /** Zona donde está parado el jugador: muestra el prompt. */
  zonaCercana: Ubicacion | null;
  /** Zona con el overlay abierto. Mientras no es null, el jugador no se mueve. */
  zonaAbierta: Ubicacion | null;
  /** Lugares abiertos alguna vez, en el orden de UBICACIONES. Llenan la barra de Respeto. */
  visitadas: readonly Ubicacion[];
  personaje: Personaje;
  selectorAbierto: boolean;
  mapaAbierto: boolean;
  /** Lugar marcado en el mapa: se ve en el minimapa hasta llegar. */
  destino: Ubicacion | null;
  sonido: boolean;
  setZonaCercana: (zona: Ubicacion | null) => void;
  abrirZona: (zona: Ubicacion) => void;
  cerrarZona: () => void;
  abrirSelector: () => void;
  cerrarSelector: () => void;
  setPersonaje: (personaje: Personaje) => void;
  olvidarProgreso: () => void;
  alternarSonido: () => void;
  abrirMapa: () => void;
  cerrarMapa: () => void;
  setDestino: (destino: Ubicacion | null) => void;
}

export type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem'>;

export function browserStorage(): KeyValueStorage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    // Con los datos de sitio bloqueados, acceder a localStorage tira.
    return null;
  }
}

function read(storage: KeyValueStorage | null, key: string): unknown {
  try {
    const raw = storage?.getItem(key);
    return raw ? (JSON.parse(raw) as unknown) : null;
  } catch {
    return null;
  }
}

function write(storage: KeyValueStorage | null, key: string, value: unknown) {
  try {
    storage?.setItem(key, JSON.stringify(value));
  } catch {
    // Sin espacio o sin permiso: el progreso dura lo que dure la pestaña.
  }
}

export function parseVisitadas(value: unknown): Ubicacion[] {
  if (!Array.isArray(value)) return [];
  return UBICACIONES.filter((ubicacion) => value.includes(ubicacion));
}

export function parsePersonaje(value: unknown): Personaje {
  if (typeof value !== 'object' || value === null) return PERSONAJE_POR_DEFECTO;
  const record = value as Record<string, unknown>;
  const token = (slot: keyof Personaje): PaletteToken => {
    const candidate = record[slot];
    return PALETTE_TOKENS.find((t) => t === candidate) ?? PERSONAJE_POR_DEFECTO[slot];
  };
  return { skin: token('skin'), shirt: token('shirt'), hair: token('hair') };
}

const samePersonaje = (a: Personaje, b: Personaje) => a.skin === b.skin && a.shirt === b.shirt && a.hair === b.hair;

export function createGameStore(storage: KeyValueStorage | null = browserStorage()) {
  const store = createStore<GameState>()((set) => ({
    zonaCercana: null,
    zonaAbierta: null,
    visitadas: parseVisitadas(read(storage, VISITADAS_KEY)),
    personaje: parsePersonaje(read(storage, PERSONAJE_KEY)),
    selectorAbierto: false,
    mapaAbierto: false,
    destino: null,
    sonido: read(storage, SONIDO_KEY) !== false,
    // Devolver el mismo estado evita notificar a los suscriptores: el motor llama
    // a esto en cada frame y React solo se entera cuando la zona cambia.
    setZonaCercana: (zona) => set((state) => (state.zonaCercana === zona ? state : { zonaCercana: zona })),
    abrirZona: (zona) =>
      set((state) => {
        if (state.selectorAbierto || state.mapaAbierto || state.zonaAbierta === zona) return state;
        const visitadas = state.visitadas.includes(zona)
          ? state.visitadas
          : UBICACIONES.filter((u) => u === zona || state.visitadas.includes(u));
        return { zonaAbierta: zona, visitadas };
      }),
    cerrarZona: () => set((state) => (state.zonaAbierta === null ? state : { zonaAbierta: null })),
    abrirSelector: () =>
      set((state) => (state.selectorAbierto || state.mapaAbierto || state.zonaAbierta !== null ? state : { selectorAbierto: true })),
    cerrarSelector: () => set((state) => (state.selectorAbierto ? { selectorAbierto: false } : state)),
    setPersonaje: (personaje) => set((state) => (samePersonaje(state.personaje, personaje) ? state : { personaje })),
    olvidarProgreso: () => set((state) => (state.visitadas.length === 0 ? state : { visitadas: [] })),
    alternarSonido: () => set((state) => ({ sonido: !state.sonido })),
    abrirMapa: () =>
      set((state) => (state.mapaAbierto || state.selectorAbierto || state.zonaAbierta !== null ? state : { mapaAbierto: true })),
    cerrarMapa: () => set((state) => (state.mapaAbierto ? { mapaAbierto: false } : state)),
    setDestino: (destino) => set((state) => (state.destino === destino ? state : { destino })),
  }));
  store.subscribe((state, previous) => {
    if (state.visitadas !== previous.visitadas) write(storage, VISITADAS_KEY, state.visitadas);
    if (state.personaje !== previous.personaje) write(storage, PERSONAJE_KEY, state.personaje);
    if (state.sonido !== previous.sonido) write(storage, SONIDO_KEY, state.sonido);
  });
  return store;
}

export type GameStore = ReturnType<typeof createGameStore>;
