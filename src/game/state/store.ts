import { createStore } from 'zustand/vanilla';
import { PALETTE_TOKENS, type PaletteToken } from '@/game/core/palette';
import { BEARDS, BOTTOMS, BUILDS, FACES, GLASSES, HAIR_STYLES, HATS, type CharacterStyle } from '@/game/entities/art/player-sheet';
import { nextStation } from '@/game/audio/radio-stations';
import type { Mensaje } from '@/game/hud/phone/mensajes';
import { STICKERS } from '@/game/world/city/stickers';
import { canjeable, normalizarCodigo, siguienteArma, type Arma } from '@/game/world/city/weapons';
import { UBICACIONES, type Ubicacion } from '@/lib/ubicaciones';
import { avatarDe, claveNombre, limpiarNombre, nombreValido, parseVecino, type Sexo, type Vecino } from './vecino';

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
  anteojos: NonNullable<CharacterStyle['glasses']>;
  barba: NonNullable<CharacterStyle['beard']>;
  cara: NonNullable<CharacterStyle['face']>;
}

export type ColorSlot = 'skin' | 'shirt' | 'hair' | 'pants';
export type EstiloSlot = 'pelo' | 'gorro' | 'cuerpo' | 'abajo' | 'anteojos' | 'barba' | 'cara';

export const PERSONAJE_POR_DEFECTO: Personaje = {
  skin: 'peach',
  shirt: 'pink',
  hair: 'line',
  pants: 'violet',
  pelo: 'corto',
  gorro: 'ninguno',
  cuerpo: 'medio',
  abajo: 'pantalon',
  anteojos: 'ninguno',
  barba: 'ninguna',
  cara: 'simple',
};

export const OPCIONES_ESTILO = { pelo: HAIR_STYLES, gorro: HATS, cuerpo: BUILDS, abajo: BOTTOMS, anteojos: GLASSES, barba: BEARDS, cara: FACES } as const;

export const estiloDe = (personaje: Personaje): CharacterStyle => ({
  hair: personaje.pelo,
  hat: personaje.gorro,
  build: personaje.cuerpo,
  bottom: personaje.abajo,
  glasses: personaje.anteojos,
  beard: personaje.barba,
  face: personaje.cara,
});

const VISITADAS_KEY = 'vice-aires:visitadas';
const PERSONAJE_KEY = 'vice-aires:personaje';
const SONIDO_KEY = 'vice-aires:sonido';
const FIGURITAS_KEY = 'vice-aires:figuritas';
const CODIGOS_KEY = 'vice-aires:codigos';
const LEIDOS_KEY = 'vice-aires:mensajes-leidos';
const LLAMADA_KEY = 'vice-aires:llamada-hecha';
const MENSAJES_KEY = 'vice-aires:mensajes';
const VECINO_KEY = 'vice-aires:vecino';
const SIN_DNI_KEY = 'vice-aires:sin-dni';
const LIVIANO_KEY = 'vice-aires:liviano';

export type RadioEstado = 'apagada' | 'sintonizando' | 'sonando' | 'sin-senal';

export type AppTelefono = 'proyectos' | 'mensajes' | 'contactos' | 'galeria' | 'clima' | 'radio' | 'figuritas' | 'viajes' | 'dni' | 'codigos' | 'llamada';

/** Lo que pasa al canjear un código en el teléfono. */
export type Canje = 'ok' | 'repetido' | 'invalido';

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
  /** Códigos canjeados (normalizados). Se guardan. */
  codigos: readonly string[];
  /** Modo Martín prendido: ciudad en rojo y armas. Arranca apagado en cada visita. */
  modoMartin: boolean;
  arma: Arma;
  /** Gente que bajó en esta visita con el modo Martín. */
  bajas: number;
  /** Quien sacó el DNI de Vice Aires: su nombre y su sexo arman el avatar. Se guarda. */
  vecino: Vecino | null;
  /** Entró sin DNI: la bienvenida no se vuelve a abrir sola. Se guarda. */
  sinDni: boolean;
  /** Bienvenida con el formulario del DNI. */
  dniAbierto: boolean;
  /** Modo liviano: sin sombras ni nubes, con menos gente, autos y gotas. */
  liviano: boolean;
  /** Lo que se eligió a mano (se guarda); null deja que se prenda solo si el juego va lento. */
  livianoElegido: boolean | null;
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
  /** Canjea un código del teléfono; si es el de Martín, además prende el modo. */
  canjearCodigo: (texto: string) => Canje;
  alternarModoMartin: () => void;
  elegirArma: (arma: Arma) => void;
  /** La siguiente arma (tecla Q o el botón del celular). */
  cambiarArma: () => void;
  sumarBajas: (cantidad: number) => void;
  /** Abre la bienvenida del DNI; si estaban abiertos el teléfono o el selector, los cierra. */
  abrirDni: () => void;
  cerrarDni: () => void;
  /** Saca el DNI (hoy: AAAA-MM-DD): guarda al vecino y le pone el avatar de su nombre. */
  sacarDni: (nombre: string, sexo: Sexo, hoy: string) => void;
  alternarLiviano: () => void;
  /** El juego va lento: si nadie eligió a mano, se prende el modo liviano y avisa. */
  livianoPorLentitud: () => void;
}

/** Algo abierto que tapa el juego: no se abre otra cosa encima. */
const ocupado = (s: GameState) =>
  s.zonaAbierta !== null || s.selectorAbierto || s.mapaAbierto || s.modoFoto || s.telefonoAbierto || s.viajeAbierto || s.viaje !== null || s.dniAbierto;

export function parseMensajes(value: unknown): Mensaje[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((m: unknown) => {
    if (typeof m !== 'object' || m === null) return [];
    const { id, texto } = m as Record<string, unknown>;
    return typeof id === 'string' && typeof texto === 'string' ? [{ id, texto }] : [];
  });
}

/** Solo los códigos que existen: lo guardado a mano no desbloquea nada. */
export function parseCodigos(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const codigos = value.filter((codigo): codigo is string => typeof codigo === 'string' && canjeable(codigo) !== null).map(normalizarCodigo);
  return [...new Set(codigos)];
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
    anteojos: choice('anteojos'),
    barba: choice('barba'),
    cara: choice('cara'),
  };
}

const samePersonaje = (a: Personaje, b: Personaje) =>
  (Object.keys(PERSONAJE_POR_DEFECTO) as (keyof Personaje)[]).every((key) => a[key] === b[key]);

export function createGameStore(storage: KeyValueStorage | null = browserStorage()) {
  const livianoGuardado = read(storage, LIVIANO_KEY);
  const livianoElegido = typeof livianoGuardado === 'boolean' ? livianoGuardado : null;
  const store = createStore<GameState>()((set, get) => ({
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
    codigos: parseCodigos(read(storage, CODIGOS_KEY)),
    modoMartin: false,
    arma: 'pistola',
    bajas: 0,
    vecino: parseVecino(read(storage, VECINO_KEY)),
    sinDni: read(storage, SIN_DNI_KEY) === true,
    dniAbierto: false,
    liviano: livianoElegido ?? false,
    livianoElegido,
    // Devolver el mismo estado evita notificar a los suscriptores: el motor llama
    // a esto en cada frame y React solo se entera cuando la zona cambia.
    setZonaCercana: (zona) => set((state) => (state.zonaCercana === zona ? state : { zonaCercana: zona })),
    abrirZona: (zona) =>
      set((state) => {
        if (state.selectorAbierto || state.mapaAbierto || state.modoFoto || state.telefonoAbierto || state.viajeAbierto || state.viaje !== null || state.dniAbierto || state.zonaAbierta === zona) {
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
        if (state.viaje !== null || state.zonaAbierta !== null || state.selectorAbierto || state.mapaAbierto || state.modoFoto || state.dniAbierto) return state;
        return { recorrido: 0, telefonoAbierto: false, appTelefono: null, viajeAbierto: false };
      }),
    avanzarRecorrido: (total) =>
      set((state) => (state.recorrido === null ? state : { recorrido: state.recorrido + 1 < total ? state.recorrido + 1 : null })),
    salirRecorrido: () => set((state) => (state.recorrido === null ? state : { recorrido: null })),
    canjearCodigo: (texto) => {
      const premio = canjeable(texto);
      if (!premio) return 'invalido';
      const codigo = normalizarCodigo(texto);
      const repetido = get().codigos.includes(codigo);
      set((state) => ({ codigos: repetido ? state.codigos : [...state.codigos, codigo], modoMartin: true }));
      return repetido ? 'repetido' : 'ok';
    },
    alternarModoMartin: () => set((state) => (state.codigos.includes('martin') ? { modoMartin: !state.modoMartin } : state)),
    elegirArma: (arma) => set((state) => (state.arma === arma ? state : { arma })),
    cambiarArma: () => set((state) => ({ arma: siguienteArma(state.arma) })),
    sumarBajas: (cantidad) => set((state) => (cantidad > 0 ? { bajas: state.bajas + cantidad } : state)),
    abrirDni: () =>
      set((state) => {
        // El teléfono y el selector tienen botones para sacar el DNI: esos se cierran solos.
        const sinTelefonoNiSelector = { ...state, telefonoAbierto: false, selectorAbierto: false };
        if (state.dniAbierto || state.recorrido !== null || ocupado(sinTelefonoNiSelector)) return state;
        return { dniAbierto: true, telefonoAbierto: false, appTelefono: null, selectorAbierto: false };
      }),
    cerrarDni: () => set((state) => (state.dniAbierto ? { dniAbierto: false, sinDni: state.sinDni || state.vecino === null } : state)),
    sacarDni: (nombre, sexo, hoy) =>
      set((state) => {
        if (!nombreValido(nombre)) return state;
        const limpio = limpiarNombre(nombre);
        const anterior = state.vecino;
        // Volver a sacarlo con el mismo nombre y sexo no cambia la fecha del carnet.
        const mismo = anterior !== null && anterior.sexo === sexo && claveNombre(anterior.nombre) === claveNombre(limpio);
        return { vecino: { nombre: limpio, sexo, desde: mismo ? anterior.desde : hoy }, personaje: avatarDe(limpio, sexo) };
      }),
    alternarLiviano: () => set((state) => ({ liviano: !state.liviano, livianoElegido: !state.liviano })),
    livianoPorLentitud: () =>
      set((state) => {
        if (state.liviano || state.livianoElegido !== null) return state;
        const texto = 'Iba lento: prendí el modo rendimiento. Lo apagás arriba a la izquierda.';
        return { liviano: true, notificacion: { de: 'Vice Aires', texto, clave: (state.notificacion?.clave ?? 0) + 1 } };
      }),
  }));
  store.subscribe((state, previous) => {
    if (state.visitadas !== previous.visitadas) write(storage, VISITADAS_KEY, state.visitadas);
    if (state.personaje !== previous.personaje) write(storage, PERSONAJE_KEY, state.personaje);
    if (state.sonido !== previous.sonido) write(storage, SONIDO_KEY, state.sonido);
    if (state.figuritas !== previous.figuritas) write(storage, FIGURITAS_KEY, state.figuritas);
    if (state.codigos !== previous.codigos) write(storage, CODIGOS_KEY, state.codigos);
    if (state.mensajes !== previous.mensajes) write(storage, MENSAJES_KEY, state.mensajes);
    if (state.mensajesLeidos !== previous.mensajesLeidos) write(storage, LEIDOS_KEY, state.mensajesLeidos);
    if (state.llamadaHecha !== previous.llamadaHecha) write(storage, LLAMADA_KEY, state.llamadaHecha);
    if (state.vecino !== previous.vecino) write(storage, VECINO_KEY, state.vecino);
    if (state.sinDni !== previous.sinDni) write(storage, SIN_DNI_KEY, state.sinDni);
    if (state.livianoElegido !== previous.livianoElegido && state.livianoElegido !== null) write(storage, LIVIANO_KEY, state.livianoElegido);
  });
  return store;
}

export type GameStore = ReturnType<typeof createGameStore>;
