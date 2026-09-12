import { createStore } from 'zustand/vanilla';
import { PALETTE_TOKENS, type PaletteToken } from '@/game/core/palette';
import { BOTTOMS, BUILDS, HAIR_STYLES, HATS, type CharacterStyle } from '@/game/entities/art/player-sheet';
import { nextStation } from '@/game/audio/radio-stations';
import type { Mensaje } from '@/game/hud/phone/mensajes';
import { STICKERS } from '@/game/world/city/stickers';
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
const FIGURITAS_KEY = 'vice-aires:figuritas';
const LEIDOS_KEY = 'vice-aires:mensajes-leidos';
const LLAMADA_KEY = 'vice-aires:llamada-hecha';
const MENSAJES_KEY = 'vice-aires:mensajes';

export type RadioEstado = 'apagada' | 'sintonizando' | 'sonando' | 'sin-senal';

export type AppTelefono = 'proyectos' | 'mensajes' | 'contactos' | 'galeria' | 'clima' | 'radio' | 'figuritas' | 'viajes' | 'llamada';

export interface PostalGuardada {
  url: string;
  nombre: string;
}

/** Postales que guarda la galería: las más viejas se liberan. */
export const MAX_POSTALES = 12;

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
  telefonoAbierto: boolean;
  /** App abierta en el teléfono; null es la pantalla de inicio. */
  appTelefono: AppTelefono | null;
  /** Postales sacadas en esta visita (URLs de blob), la más nueva primero. */
  postales: readonly PostalGuardada[];
  /** Cuántos mensajes de Tito ya se leyeron. */
  mensajesLeidos: number;
  /** Tito llama al llegar al Obelisco para pasar el CV, una sola vez. */
  llamada: 'entrante' | null;
  llamadaHecha: boolean;
  /** Figuritas juntadas (ids de STICKERS), en el orden del álbum. */
  figuritas: readonly string[];
  /** Mensajes de Tito que ya llegaron, en orden. */
  mensajes: readonly Mensaje[];
  /** Lo último que llegó al teléfono (un mensaje, una figurita): `clave` cambia con cada una. */
  notificacion: { de: string; texto: string; clave: number } | null;
  /** Parada de colectivo o boca de subte junto a la que está el jugador. */
  transporteCercano: string | null;
  /** Elegir adónde viajar. */
  viajeAbierto: boolean;
  /** Viaje en curso: la transición tapa la pantalla mientras el jugador cambia de lugar. */
  viaje: { desde: string; hasta: string } | null;
  /** Paso del recorrido rápido por los lugares, o null. */
  recorrido: number | null;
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
  /** Una emisora puntual (índice de RADIO_STATIONS) o null para apagar: la usa el teléfono. */
  sintonizarRadio: (radio: number | null) => void;
  setRadioEstado: (estado: Exclude<RadioEstado, 'apagada'>) => void;
  /** Abre el teléfono (en una app, o en el inicio) o, si ya está abierto, cambia de app. */
  abrirTelefono: (app?: AppTelefono | null) => void;
  cerrarTelefono: () => void;
  guardarPostal: (postal: PostalGuardada) => void;
  leerMensajes: (cantidad: number) => void;
  recibirLlamada: () => void;
  atenderLlamada: () => void;
  cortarLlamada: () => void;
  agregarFigurita: (id: string) => void;
  /** Llega un mensaje de Tito (una sola vez por id) y avisa en el teléfono. */
  recibirMensaje: (mensaje: Mensaje) => void;
  setTransporteCercano: (id: string | null) => void;
  abrirViaje: () => void;
  cerrarViaje: () => void;
  viajarA: (hasta: string) => void;
  terminarViaje: () => void;
  empezarRecorrido: () => void;
  /** Pasa al lugar siguiente; después del último termina. */
  avanzarRecorrido: (total: number) => void;
  salirRecorrido: () => void;
}

/** Algo abierto que tapa el juego: no se abre otra cosa encima. */
const ocupado = (s: GameState) =>
  s.zonaAbierta !== null || s.selectorAbierto || s.mapaAbierto || s.modoFoto || s.telefonoAbierto || s.viajeAbierto || s.viaje !== null;

export function parseMensajes(value: unknown): Mensaje[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((m: unknown) => {
    if (typeof m !== 'object' || m === null) return [];
    const { id, texto } = m as Record<string, unknown>;
    return typeof id === 'string' && typeof texto === 'string' ? [{ id, texto }] : [];
  });
}

export function parseFiguritas(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return STICKERS.filter((sticker) => value.includes(sticker.id)).map((sticker) => sticker.id);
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
    telefonoAbierto: false,
    appTelefono: null,
    postales: [],
    mensajesLeidos: (() => {
      const leidos = read(storage, LEIDOS_KEY);
      return typeof leidos === 'number' && Number.isInteger(leidos) && leidos >= 0 ? leidos : 0;
    })(),
    llamada: null,
    llamadaHecha: read(storage, LLAMADA_KEY) === true,
    figuritas: parseFiguritas(read(storage, FIGURITAS_KEY)),
    mensajes: parseMensajes(read(storage, MENSAJES_KEY)),
    notificacion: null,
    transporteCercano: null,
    viajeAbierto: false,
    viaje: null,
    recorrido: null,
    // Devolver el mismo estado evita notificar a los suscriptores: el motor llama
    // a esto en cada frame y React solo se entera cuando la zona cambia.
    setZonaCercana: (zona) => set((state) => (state.zonaCercana === zona ? state : { zonaCercana: zona })),
    abrirZona: (zona) =>
      set((state) => {
        if (state.selectorAbierto || state.mapaAbierto || state.modoFoto || state.telefonoAbierto || state.viajeAbierto || state.viaje !== null || state.zonaAbierta === zona) {
          return state;
        }
        const visitadas = state.visitadas.includes(zona)
          ? state.visitadas
          : UBICACIONES.filter((u) => u === zona || state.visitadas.includes(u));
        return { zonaAbierta: zona, visitadas };
      }),
    cerrarZona: () => set((state) => (state.zonaAbierta === null ? state : { zonaAbierta: null })),
    abrirSelector: () =>
      set((state) => (ocupado(state) ? state : { selectorAbierto: true })),
    cerrarSelector: () => set((state) => (state.selectorAbierto ? { selectorAbierto: false } : state)),
    setPersonaje: (personaje) => set((state) => (samePersonaje(state.personaje, personaje) ? state : { personaje })),
    olvidarProgreso: () => set((state) => (state.visitadas.length === 0 ? state : { visitadas: [] })),
    alternarSonido: () => set((state) => ({ sonido: !state.sonido })),
    abrirMapa: () =>
      set((state) => (ocupado(state) ? state : { mapaAbierto: true })),
    cerrarMapa: () => set((state) => (state.mapaAbierto ? { mapaAbierto: false } : state)),
    abrirFoto: () =>
      set((state) => (ocupado(state) ? state : { modoFoto: true })),
    cerrarFoto: () => set((state) => (state.modoFoto ? { modoFoto: false } : state)),
    setDestino: (destino) => set((state) => (state.destino === destino ? state : { destino })),
    cambiarRadio: () =>
      set((state) => {
        const radio = nextStation(state.radio);
        return { radio, radioEstado: radio === null ? 'apagada' : 'sintonizando' };
      }),
    apagarRadio: () => set((state) => (state.radio === null ? state : { radio: null, radioEstado: 'apagada' })),
    sintonizarRadio: (radio) =>
      set((state) => {
        if (state.radio === radio) return state;
        return radio === null ? { radio: null, radioEstado: 'apagada' } : { radio, radioEstado: 'sintonizando' };
      }),
    setRadioEstado: (radioEstado) => set((state) => (state.radio === null || state.radioEstado === radioEstado ? state : { radioEstado })),
    abrirTelefono: (app = null) =>
      set((state) => {
        if (state.telefonoAbierto) return state.appTelefono === app ? state : { appTelefono: app };
        return ocupado(state) ? state : { telefonoAbierto: true, appTelefono: app };
      }),
    cerrarTelefono: () => set((state) => (state.telefonoAbierto ? { telefonoAbierto: false, appTelefono: null } : state)),
    guardarPostal: (postal) =>
      set((state) => {
        // Las que se caen de la galería liberan su imagen.
        for (const vieja of state.postales.slice(MAX_POSTALES - 1)) URL.revokeObjectURL(vieja.url);
        return { postales: [postal, ...state.postales.slice(0, MAX_POSTALES - 1)] };
      }),
    leerMensajes: (cantidad) => set((state) => (cantidad > state.mensajesLeidos ? { mensajesLeidos: cantidad } : state)),
    recibirLlamada: () => set((state) => (state.llamadaHecha || state.llamada !== null ? state : { llamada: 'entrante' })),
    atenderLlamada: () =>
      set((state) => {
        if (state.llamada === null) return state;
        const libre = !ocupado(state) || state.telefonoAbierto;
        return libre ? { llamada: null, llamadaHecha: true, telefonoAbierto: true, appTelefono: 'llamada' } : { llamada: null, llamadaHecha: true };
      }),
    cortarLlamada: () => set((state) => (state.llamada === null ? state : { llamada: null, llamadaHecha: true })),
    agregarFigurita: (id) =>
      set((state) => {
        const sticker = STICKERS.find((s) => s.id === id);
        if (!sticker || state.figuritas.includes(id)) return state;
        const figuritas = STICKERS.filter((s) => s.id === id || state.figuritas.includes(s.id)).map((s) => s.id);
        const texto = `¡Figurita! ${sticker.nombre} (${figuritas.length}/${STICKERS.length})`;
        return { figuritas, notificacion: { de: 'Álbum', texto, clave: (state.notificacion?.clave ?? 0) + 1 } };
      }),
    recibirMensaje: (mensaje) =>
      set((state) => {
        if (state.mensajes.some((m) => m.id === mensaje.id)) return state;
        return { mensajes: [...state.mensajes, mensaje], notificacion: { de: 'Tito', texto: mensaje.texto, clave: (state.notificacion?.clave ?? 0) + 1 } };
      }),
    setTransporteCercano: (id) => set((state) => (state.transporteCercano === id ? state : { transporteCercano: id })),
    abrirViaje: () => set((state) => (state.transporteCercano === null || state.recorrido !== null || ocupado(state) ? state : { viajeAbierto: true })),
    cerrarViaje: () => set((state) => (state.viajeAbierto ? { viajeAbierto: false } : state)),
    viajarA: (hasta) =>
      set((state) => (state.viajeAbierto && state.transporteCercano ? { viajeAbierto: false, viaje: { desde: state.transporteCercano, hasta } } : state)),
    terminarViaje: () => set((state) => (state.viaje === null ? state : { viaje: null })),
    empezarRecorrido: () =>
      set((state) => {
        if (state.viaje !== null || state.zonaAbierta !== null || state.selectorAbierto || state.mapaAbierto || state.modoFoto) return state;
        return { recorrido: 0, telefonoAbierto: false, appTelefono: null, viajeAbierto: false };
      }),
    avanzarRecorrido: (total) =>
      set((state) => (state.recorrido === null ? state : { recorrido: state.recorrido + 1 < total ? state.recorrido + 1 : null })),
    salirRecorrido: () => set((state) => (state.recorrido === null ? state : { recorrido: null })),
  }));
  store.subscribe((state, previous) => {
    if (state.visitadas !== previous.visitadas) write(storage, VISITADAS_KEY, state.visitadas);
    if (state.personaje !== previous.personaje) write(storage, PERSONAJE_KEY, state.personaje);
    if (state.sonido !== previous.sonido) write(storage, SONIDO_KEY, state.sonido);
    if (state.figuritas !== previous.figuritas) write(storage, FIGURITAS_KEY, state.figuritas);
    if (state.mensajes !== previous.mensajes) write(storage, MENSAJES_KEY, state.mensajes);
    if (state.mensajesLeidos !== previous.mensajesLeidos) write(storage, LEIDOS_KEY, state.mensajesLeidos);
    if (state.llamadaHecha !== previous.llamadaHecha) write(storage, LLAMADA_KEY, state.llamadaHecha);
  });
  return store;
}

export type GameStore = ReturnType<typeof createGameStore>;
