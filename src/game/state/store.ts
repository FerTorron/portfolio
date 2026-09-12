import { createStore } from 'zustand/vanilla';
import { PALETTE_TOKENS, type PaletteToken } from '@/game/core/palette';
import { BOTTOMS, BUILDS, HAIR_STYLES, HATS, type CharacterStyle } from '@/game/entities/art/player-sheet';
import { nextStation } from '@/game/audio/radio-stations';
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
  pants: PaletteToken;
  pelo: CharacterStyle['hair'];
  gorro: CharacterStyle['hat'];
  cuerpo: CharacterStyle['build'];
  abajo: CharacterStyle['bottom'];
}

export type ColorSlot = 'skin' | 'shirt' | 'hair' | 'pants';
export type EstiloSlot = 'pelo' | 'gorro' | 'cuerpo' | 'abajo';

export const PERSONAJE_POR_DEFECTO: Personaje = {
  skin: 'peach',
  shirt: 'pink',
  hair: 'line',
  pants: 'violet',
  pelo: 'corto',
  gorro: 'ninguno',
  cuerpo: 'medio',
  abajo: 'pantalon',
};

export const OPCIONES_ESTILO = { pelo: HAIR_STYLES, gorro: HATS, cuerpo: BUILDS, abajo: BOTTOMS } as const;

export const estiloDe = (personaje: Personaje): CharacterStyle => ({
  hair: personaje.pelo,
  hat: personaje.gorro,
  build: personaje.cuerpo,
  bottom: personaje.abajo,
});

const VISITADAS_KEY = 'vice-aires:visitadas';
const PERSONAJE_KEY = 'vice-aires:personaje';
const SONIDO_KEY = 'vice-aires:sonido';

export type RadioEstado = 'apagada' | 'sintonizando' | 'sonando' | 'sin-senal';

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
  /** Modo foto: sin HUD, con la barra para sacar postales. El jugador puede caminar. */
  modoFoto: boolean;
  /** Lugar marcado en el mapa: se ve en el minimapa hasta llegar. */
  destino: Ubicacion | null;
  sonido: boolean;
  /** Emisora sintonizada (índice de RADIO_STATIONS) o null. No se guarda: nunca arranca sola. */
  radio: number | null;
  radioEstado: RadioEstado;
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
  abrirFoto: () => void;
  cerrarFoto: () => void;
  setDestino: (destino: Ubicacion | null) => void;
  /** La próxima emisora del dial (después de la última, apagada). */
  cambiarRadio: () => void;
  apagarRadio: () => void;
  setRadioEstado: (estado: Exclude<RadioEstado, 'apagada'>) => void;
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
  const token = (slot: ColorSlot): PaletteToken => {
    const candidate = record[slot];
    return PALETTE_TOKENS.find((t) => t === candidate) ?? PERSONAJE_POR_DEFECTO[slot];
  };
  const choice = <S extends EstiloSlot>(slot: S): Personaje[S] => {
    const options: readonly string[] = OPCIONES_ESTILO[slot];
    const candidate = record[slot];
    return (typeof candidate === 'string' && options.includes(candidate) ? candidate : PERSONAJE_POR_DEFECTO[slot]) as Personaje[S];
  };
  return {
    skin: token('skin'),
    shirt: token('shirt'),
    hair: token('hair'),
    pants: token('pants'),
    pelo: choice('pelo'),
    gorro: choice('gorro'),
    cuerpo: choice('cuerpo'),
    abajo: choice('abajo'),
  };
}

const samePersonaje = (a: Personaje, b: Personaje) =>
  (Object.keys(PERSONAJE_POR_DEFECTO) as (keyof Personaje)[]).every((key) => a[key] === b[key]);

export function createGameStore(storage: KeyValueStorage | null = browserStorage()) {
  const store = createStore<GameState>()((set) => ({
    zonaCercana: null,
    zonaAbierta: null,
    visitadas: parseVisitadas(read(storage, VISITADAS_KEY)),
    personaje: parsePersonaje(read(storage, PERSONAJE_KEY)),
    selectorAbierto: false,
    mapaAbierto: false,
    modoFoto: false,
    destino: null,
    sonido: read(storage, SONIDO_KEY) !== false,
    radio: null,
    radioEstado: 'apagada',
    // Devolver el mismo estado evita notificar a los suscriptores: el motor llama
    // a esto en cada frame y React solo se entera cuando la zona cambia.
    setZonaCercana: (zona) => set((state) => (state.zonaCercana === zona ? state : { zonaCercana: zona })),
    abrirZona: (zona) =>
      set((state) => {
        if (state.selectorAbierto || state.mapaAbierto || state.modoFoto || state.zonaAbierta === zona) return state;
        const visitadas = state.visitadas.includes(zona)
          ? state.visitadas
          : UBICACIONES.filter((u) => u === zona || state.visitadas.includes(u));
        return { zonaAbierta: zona, visitadas };
      }),
    cerrarZona: () => set((state) => (state.zonaAbierta === null ? state : { zonaAbierta: null })),
    abrirSelector: () =>
      set((state) => (state.selectorAbierto || state.mapaAbierto || state.modoFoto || state.zonaAbierta !== null ? state : { selectorAbierto: true })),
    cerrarSelector: () => set((state) => (state.selectorAbierto ? { selectorAbierto: false } : state)),
    setPersonaje: (personaje) => set((state) => (samePersonaje(state.personaje, personaje) ? state : { personaje })),
    olvidarProgreso: () => set((state) => (state.visitadas.length === 0 ? state : { visitadas: [] })),
    alternarSonido: () => set((state) => ({ sonido: !state.sonido })),
    abrirMapa: () =>
      set((state) => (state.mapaAbierto || state.selectorAbierto || state.modoFoto || state.zonaAbierta !== null ? state : { mapaAbierto: true })),
    cerrarMapa: () => set((state) => (state.mapaAbierto ? { mapaAbierto: false } : state)),
    abrirFoto: () =>
      set((state) => (state.modoFoto || state.mapaAbierto || state.selectorAbierto || state.zonaAbierta !== null ? state : { modoFoto: true })),
    cerrarFoto: () => set((state) => (state.modoFoto ? { modoFoto: false } : state)),
    setDestino: (destino) => set((state) => (state.destino === destino ? state : { destino })),
    cambiarRadio: () =>
      set((state) => {
        const radio = nextStation(state.radio);
        return { radio, radioEstado: radio === null ? 'apagada' : 'sintonizando' };
      }),
    apagarRadio: () => set((state) => (state.radio === null ? state : { radio: null, radioEstado: 'apagada' })),
    setRadioEstado: (radioEstado) => set((state) => (state.radio === null || state.radioEstado === radioEstado ? state : { radioEstado })),
  }));
  store.subscribe((state, previous) => {
    if (state.visitadas !== previous.visitadas) write(storage, VISITADAS_KEY, state.visitadas);
    if (state.personaje !== previous.personaje) write(storage, PERSONAJE_KEY, state.personaje);
    if (state.sonido !== previous.sonido) write(storage, SONIDO_KEY, state.sonido);
  });
  return store;
}

export type GameStore = ReturnType<typeof createGameStore>;
