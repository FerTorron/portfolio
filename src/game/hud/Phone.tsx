import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useStore } from 'zustand';
import { RADIO_STATIONS, stationLabel } from '@/game/audio/radio-stations';
import type { AppTelefono, GameStore, RadioEstado } from '@/game/state/store';
import { STICKERS } from '@/game/world/city/stickers';
import { STICKER_LOGOS } from './sticker-logos';
import { SUBTE_STATIONS, TRANSIT_STOPS } from '@/game/world/city/transit';
import type { DayClock } from '@/game/world/day-clock';
import { periodAt } from '@/game/world/daylight';
import type { Weather } from '@/game/world/weather';
import type { ContenidoData } from '@/lib/contenido';
import { CV_URL } from '@/lib/perfil';
import { DniAcciones, DniCard } from './DniCard';
import CodigosApp from './phone/CodigosApp';
import { useCoarsePointer } from './TouchControls';

interface Props {
  store: GameStore;
  contenido: ContenidoData;
  /** Solo si la escena tiene ciclo de día. */
  clock: DayClock | null;
  weather: Weather;
  hasMap: boolean;
}

type Icono = readonly string[];

/** Íconos de 8×8 píxeles: cada "#" es un píxel. */
const ICONOS: Record<AppTelefono | 'mapa' | 'camara', Icono> = {
  proyectos: ['........', '###.....', '########', '#......#', '#......#', '#......#', '########', '........'],
  mensajes: ['........', '#######.', '#.....#.', '#.#.#.#.', '#.....#.', '#######.', '.##.....', '........'],
  contactos: ['..###...', '..###...', '..###...', '........', '.#####..', '#######.', '#######.', '........'],
  mapa: ['..####..', '.##..##.', '.##..##.', '..####..', '..####..', '...##...', '...##...', '........'],
  camara: ['........', '..##....', '########', '#..##..#', '#.#..#.#', '#..##..#', '########', '........'],
  galeria: ['########', '#......#', '#.##...#', '#......#', '#...#..#', '#..###.#', '########', '........'],
  clima: ['...#....', '.#...#..', '..###...', '#.###.#.', '..###...', '.#...#..', '...#....', '........'],
  radio: ['......#.', '.....#..', '########', '#.##...#', '#.##.#.#', '#.##...#', '########', '........'],
  figuritas: ['...#....', '...#....', '#######.', '.#####..', '..###...', '.##.##..', '#.....#.', '........'],
  viajes: ['########', '#..#..##', '#..#..##', '########', '########', '.##..##.', '........', '........'],
  dni: ['........', '########', '#.##...#', '#.##.#.#', '#......#', '#.##.#.#', '########', '........'],
  codigos: ['........', '.###....', '#...#...', '#...####', '#...#.#.', '.###..#.', '........', '........'],
  llamada: ['.##.....', '###.....', '###.....', '.##.....', '..##....', '...####.', '....###.', '........'],
};

const APPS: readonly { id: AppTelefono | 'mapa' | 'camara'; nombre: string; fondo: string; tinta?: string }[] = [
  { id: 'proyectos', nombre: 'Proyectos', fondo: 'var(--pink)' },
  { id: 'mensajes', nombre: 'Mensajes', fondo: 'var(--teal)' },
  { id: 'contactos', nombre: 'Contactos', fondo: 'var(--violet)' },
  { id: 'mapa', nombre: 'Mapa', fondo: 'var(--sky)' },
  { id: 'camara', nombre: 'Cámara', fondo: 'var(--coral)' },
  { id: 'galeria', nombre: 'Galería', fondo: 'var(--amber)' },
  { id: 'clima', nombre: 'Clima', fondo: 'var(--sky)' },
  { id: 'radio', nombre: 'Radio', fondo: 'var(--orange)' },
  { id: 'figuritas', nombre: 'Figuritas', fondo: 'var(--amber)' },
  { id: 'viajes', nombre: 'Viajes', fondo: 'var(--teal)' },
  { id: 'dni', nombre: 'DNI', fondo: 'var(--peach)' },
  { id: 'codigos', nombre: 'Códigos', fondo: 'var(--night)', tinta: 'var(--amber)' },
];

const TITULOS: Record<AppTelefono, string> = {
  proyectos: 'Proyectos',
  mensajes: 'Tito',
  contactos: 'Contactos',
  galeria: 'Galería',
  clima: 'Clima y hora',
  radio: 'Radio',
  figuritas: 'Álbum de figuritas',
  viajes: 'Viajes',
  dni: 'Tu DNI',
  codigos: 'Códigos',
  llamada: 'Llamada de Tito',
};

const boton = 'border-2 border-night bg-cream px-2 py-0.5 font-mono text-xs text-night aria-pressed:bg-pink aria-pressed:text-cream';
const principal = 'border-2 border-night px-3 py-1 font-display text-sm uppercase shadow-[3px_3px_0_var(--night)]';
const RADIO_ESTADO: Record<RadioEstado, string> = { apagada: 'Apagada', sintonizando: 'Sintonizando…', sonando: 'Sonando', 'sin-senal': 'Sin señal' };

/** Cuánto se ve del teléfono cerrado: la barra de estado. */
const ASOMA = '2.75rem';
/** Cerrado con una notificación o una llamada: se levanta hasta mostrarla. */
const ASOMA_NOTIFICACION = '8rem';
const ASOMA_LLAMADA = '9.5rem';
const NOTIFICACION_MS = 5000;

function PixelIcon({ icono, color = 'var(--night)' }: { icono: Icono; color?: string | undefined }) {
  return (
    <svg viewBox="0 0 8 8" className="size-7" shapeRendering="crispEdges" aria-hidden="true">
      {icono.flatMap((fila, y) => [...fila].map((c, x) => (c === '#' ? <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill={color} /> : null)))}
    </svg>
  );
}

const hhmm = (minutos: number) => `${String(Math.floor(minutos / 60) % 24).padStart(2, '0')}:${String(Math.floor(minutos % 60)).padStart(2, '0')}`;

/** Lee el reloj del juego cada medio segundo (no vive en el store: cambia todo el tiempo). */
function useMinutos(clock: DayClock | null) {
  const [minutos, setMinutos] = useState(() => (clock ? Math.floor(clock.minutes()) : 0));
  useEffect(() => {
    if (!clock) return;
    const timer = window.setInterval(() => setMinutos(Math.floor(clock.minutes())), 500);
    return () => window.clearInterval(timer);
  }, [clock]);
  return minutos;
}

/**
 * El teléfono (tecla T), abajo a la derecha. Cerrado asoma la barra de estado; al abrirlo
 * sube entero y al cerrarlo baja. Cuando llega un mensaje, una figurita o la llamada de
 * Tito se levanta un poco para mostrarlo. Abierto, el resto del HUD queda inerte.
 */
export default function Phone({ store, contenido, clock, weather, hasMap }: Props) {
  const abierto = useStore(store, (s) => s.telefonoAbierto);
  const app = useStore(store, (s) => s.appTelefono);
  const figuritas = useStore(store, (s) => s.figuritas);
  const postales = useStore(store, (s) => s.postales);
  const mensajes = useStore(store, (s) => s.mensajes);
  const leidos = useStore(store, (s) => s.mensajesLeidos);
  const notificacion = useStore(store, (s) => s.notificacion);
  const llamada = useStore(store, (s) => s.llamada);
  const radio = useStore(store, (s) => s.radio);
  const radioEstado = useStore(store, (s) => s.radioEstado);
  const vecino = useStore(store, (s) => s.vecino);
  const personaje = useStore(store, (s) => s.personaje);
  const tapado = useStore(store, (s) => s.viaje !== null || s.zonaAbierta !== null || s.mapaAbierto || s.selectorAbierto);
  const minutos = useMinutos(clock);
  const coarse = useCoarsePointer();
  const [mostrando, setMostrando] = useState<number | null>(null);
  const barraRef = useRef<HTMLButtonElement>(null);
  const eraAbierto = useRef(abierto);
  const titleId = useId();
  const sinLeer = Math.max(0, mensajes.length - leidos);

  // Cada notificación nueva asoma unos segundos (si el teléfono está cerrado).
  useEffect(() => {
    if (!notificacion) return;
    setMostrando(notificacion.clave);
    const timer = window.setTimeout(() => setMostrando((m) => (m === notificacion.clave ? null : m)), NOTIFICACION_MS);
    return () => window.clearTimeout(timer);
  }, [notificacion]);

  useEffect(() => {
    if (abierto) document.getElementById(titleId)?.focus();
    else if (eraAbierto.current) barraRef.current?.focus({ preventScroll: true });
    eraAbierto.current = abierto;
  }, [abierto, app, titleId]);

  useEffect(() => {
    if (abierto && app === 'mensajes') store.getState().leerMensajes(mensajes.length);
  }, [abierto, app, mensajes.length, store]);

  const s = () => store.getState();
  const abrirApp = (id: AppTelefono | 'mapa' | 'camara') => {
    if (id === 'mapa') {
      s().cerrarTelefono();
      s().abrirMapa();
    } else if (id === 'camara') {
      s().cerrarTelefono();
      s().abrirFoto();
    } else {
      s().abrirTelefono(id);
    }
  };
  const emisora = radio === null ? undefined : RADIO_STATIONS[radio];
  const notificando = !abierto && !tapado && notificacion !== null && mostrando === notificacion.clave;
  const asoma = llamada && !abierto ? ASOMA_LLAMADA : notificando ? ASOMA_NOTIFICACION : coarse ? '0rem' : ASOMA;
  const transform = abierto ? 'translateY(0)' : `translateY(calc(100% - ${asoma}))`;

  let contenidoApp: ReactNode = null;
  if (app === 'proyectos') {
    contenidoApp = (
      <ul className="grid gap-3">
        {[...contenido.proyectos]
          .sort((a, b) => a.orden - b.orden)
          .map((p) => (
            <li key={p.id} className="border-2 border-night bg-sand p-2">
              <p className="font-display text-lg uppercase leading-none">{p.titulo}</p>
              <p className="mt-1 font-mono text-[11px]">
                {p.rol} · {p.periodo}
              </p>
              <p className="mt-1 text-sm">{p.resumen}</p>
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  className={boton}
                  onClick={() => {
                    s().cerrarTelefono();
                    s().abrirZona(p.ubicacion);
                  }}
                >
                  Ver ficha
                </button>
                {hasMap && (
                  <button
                    type="button"
                    className={boton}
                    onClick={() => {
                      s().setDestino(p.ubicacion);
                      s().cerrarTelefono();
                    }}
                  >
                    Marcar en el mapa
                  </button>
                )}
              </div>
            </li>
          ))}
      </ul>
    );
  } else if (app === 'mensajes') {
    contenidoApp =
      mensajes.length === 0 ? (
        <p className="text-sm">Todavía no te escribió nadie.</p>
      ) : (
        <ol className="grid gap-2" aria-label="Mensajes de Tito">
          {mensajes.map((m) => (
            <li key={m.id} className="mr-6 border-2 border-night bg-sand px-2 py-1 text-sm shadow-[2px_2px_0_var(--night)]">
              {m.texto}
            </li>
          ))}
        </ol>
      );
  } else if (app === 'contactos') {
    const cabina = contenido.lugares.find((l) => l.ubicacion === 'cabina');
    contenidoApp = (
      <div className="grid gap-3">
        {cabina && cabina.links.length > 0 ? (
          <ul className="grid gap-2">
            {cabina.links.map((link) => (
              <li key={link.url}>
                <a
                  href={link.url}
                  target={link.url.startsWith('mailto:') ? undefined : '_blank'}
                  rel="noreferrer"
                  className={`${principal} block bg-violet text-center text-cream`}
                >
                  {link.etiqueta}
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm">Los contactos de Fer todavía no están cargados. Mientras, la cabina de la costanera te espera.</p>
        )}
        {CV_URL && (
          <a href={CV_URL} target="_blank" rel="noreferrer" className={`${principal} bg-amber text-center text-night`}>
            Descargar CV
          </a>
        )}
        {hasMap && (
          <button
            type="button"
            className={boton}
            onClick={() => {
              s().setDestino('cabina');
              s().cerrarTelefono();
            }}
          >
            Marcar la cabina en el mapa
          </button>
        )}
      </div>
    );
  } else if (app === 'galeria') {
    contenidoApp =
      postales.length === 0 ? (
        <div className="grid gap-3">
          <p className="text-sm">Todavía no sacaste postales.</p>
          <button type="button" className={`${principal} bg-coral text-cream`} onClick={() => abrirApp('camara')}>
            Abrir la cámara
          </button>
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-2">
          {postales.map((postal) => (
            <li key={postal.url} className="grid gap-1">
              <img src={postal.url} alt="Postal de Vice Aires" className="border-2 border-night [image-rendering:pixelated]" />
              <a href={postal.url} download={postal.nombre} className="font-mono text-[11px] underline underline-offset-2">
                Descargar
              </a>
            </li>
          ))}
        </ul>
      );
  } else if (app === 'clima') {
    contenidoApp = clock ? (
      <div className="grid gap-3">
        <p className="font-display text-5xl leading-none">{hhmm(minutos)}</p>
        <p className="font-mono text-xs">
          {periodAt(minutos / 60)} · {weather.clima === 'lluvia' ? 'Lluvia' : 'Despejado'}
        </p>
        <div className="flex flex-wrap gap-1">
          <button type="button" className={boton} onClick={() => clock.shift(-60)}>
            −1 h
          </button>
          <button type="button" className={boton} onClick={() => clock.shift(60)}>
            +1 h
          </button>
          {[
            ['Amanecer', 6 * 60 + 30],
            ['Mediodía', 13 * 60],
            ['Golden', 18 * 60],
            ['Noche', 23 * 60],
          ].map(([label, valor]) => (
            <button key={label} type="button" className={boton} onClick={() => clock.setMinutes(Number(valor))}>
              {label}
            </button>
          ))}
        </div>
        <div className="flex gap-1" role="group" aria-label="Clima">
          {(['despejado', 'lluvia'] as const).map((c) => (
            <button key={c} type="button" aria-pressed={weather.clima === c} className={boton} onClick={() => weather.set(c)}>
              {c === 'lluvia' ? 'Lluvia' : 'Despejado'}
            </button>
          ))}
        </div>
        <button type="button" className={`${principal} bg-amber text-night`} onClick={() => clock.syncToNow()}>
          Hora real
        </button>
      </div>
    ) : (
      <p className="text-sm">Acá no hay reloj: esta escena tiene la luz fija.</p>
    );
  } else if (app === 'radio') {
    contenidoApp = (
      <div className="grid gap-2">
        <p className="font-mono text-xs" aria-live="polite">
          {emisora ? `${stationLabel(emisora)} · ${RADIO_ESTADO[radioEstado]}` : 'Radio apagada'}
        </p>
        <ul className="grid gap-1">
          {RADIO_STATIONS.map((station, i) => (
            <li key={station.uuid}>
              <button
                type="button"
                aria-pressed={radio === i}
                onClick={() => s().sintonizarRadio(radio === i ? null : i)}
                className="flex w-full items-baseline justify-between border-2 border-night bg-sand px-2 py-1 text-left aria-pressed:bg-orange"
              >
                <span className="font-display text-lg uppercase leading-none">{station.nombre}</span>
                <span className="font-mono text-xs">{station.dial} FM</span>
              </button>
            </li>
          ))}
        </ul>
        {radio !== null && (
          <button type="button" className={boton} onClick={() => s().sintonizarRadio(null)}>
            Apagar
          </button>
        )}
        <p className="font-mono text-[11px]">En vivo desde cada emisora. Tecla N para cambiar sin abrir el teléfono.</p>
      </div>
    );
  } else if (app === 'figuritas') {
    contenidoApp = (
      <div className="grid gap-2">
        <p className="font-mono text-xs">
          {figuritas.length} de {STICKERS.length} · el stack con el que está hecho Vice Aires
        </p>
        <ul className="grid grid-cols-3 gap-2">
          {STICKERS.map((sticker) => {
            const tiene = figuritas.includes(sticker.id);
            return (
              <li
                key={sticker.id}
                className={`grid aspect-[3/4] place-content-center border-2 border-night p-1 text-center ${tiene ? 'shadow-[2px_2px_0_var(--night)]' : 'border-dashed bg-sand'}`}
                style={tiene ? { background: `var(--${sticker.color})`, color: `var(--${sticker.ink})` } : undefined}
              >
                {tiene ? (
                  <>
                    {STICKER_LOGOS[sticker.id] ? (
                      <svg viewBox="0 0 24 24" className="mx-auto mb-1 size-8" fill="currentColor" aria-hidden="true">
                        <path d={STICKER_LOGOS[sticker.id]?.path} />
                      </svg>
                    ) : (
                      <span className="mx-auto mb-1 font-mono text-lg font-bold leading-none" aria-hidden="true">
                        {sticker.sigla}
                      </span>
                    )}
                    <span className="font-display text-sm uppercase leading-tight">{sticker.nombre}</span>
                  </>
                ) : (
                  <>
                    <span className="font-display text-xl leading-none" aria-hidden="true">
                      ?
                    </span>
                    <span className="font-mono text-[10px] leading-tight">{sticker.pista}</span>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    );
  } else if (app === 'viajes') {
    contenidoApp = (
      <div className="grid gap-3">
        <button type="button" className={`${principal} bg-teal text-cream`} onClick={() => s().empezarRecorrido()}>
          Recorrido rápido
        </button>
        <p className="text-sm">Te llevo por los {contenido.lugares.length} lugares, uno por uno. Podés entrar a cualquiera o seguir.</p>
        <p className="font-display text-sm uppercase">Colectivo</p>
        <ul className="font-mono text-xs">
          {TRANSIT_STOPS.filter((stop) => stop.kind === 'colectivo').map((stop) => (
            <li key={stop.id}>· {stop.nombre}</li>
          ))}
        </ul>
        <p className="font-display text-sm uppercase">Subte</p>
        <ul className="font-mono text-xs">
          {SUBTE_STATIONS.map((station) => (
            <li key={station.id}>· Estación {station.nombre}</li>
          ))}
        </ul>
        <p className="text-sm">Parate junto a una parada o una boca de subte y tocá E.</p>
      </div>
    );
  } else if (app === 'dni') {
    contenidoApp = vecino ? (
      <div className="grid gap-3">
        <div className="border-2 border-night shadow-[2px_2px_0_var(--night)]">
          <DniCard vecino={vecino} personaje={personaje} />
        </div>
        <DniAcciones vecino={vecino} personaje={personaje} />
        <button type="button" className={boton} onClick={() => s().abrirDni()}>
          Sacar otro DNI
        </button>
      </div>
    ) : (
      <div className="grid gap-3">
        <p className="text-sm">Todavía no sacaste tu DNI de Vice Aires. Con tu nombre se arma un personaje único.</p>
        <button type="button" className={`${principal} bg-pink text-cream`} onClick={() => s().abrirDni()}>
          Sacar el DNI
        </button>
      </div>
    );
  } else if (app === 'codigos') {
    contenidoApp = <CodigosApp store={store} />;
  } else if (app === 'llamada') {
    contenidoApp = (
      <div className="grid gap-3">
        <p className="text-sm">—¡Llegaste al Obelisco! Fer me pidió que te pase su CV. Cualquier cosa, estoy en el teléfono.</p>
        {CV_URL && (
          <a href={CV_URL} target="_blank" rel="noreferrer" className={`${principal} bg-amber text-center text-night`}>
            Descargar CV
          </a>
        )}
        <button type="button" className={`${principal} bg-pink text-cream`} onClick={() => s().cerrarTelefono()}>
          Colgar
        </button>
      </div>
    );
  }

  return (
    <section
      role={abierto ? 'dialog' : undefined}
      aria-modal={abierto || undefined}
      aria-labelledby={titleId}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && abierto) {
          event.preventDefault();
          s().cerrarTelefono();
        }
      }}
      className="pointer-events-auto fixed bottom-0 right-2 z-30 w-[min(22rem,calc(100vw-1rem))] transition-transform duration-300 [transition-timing-function:steps(6,end)] motion-reduce:transition-none sm:right-6"
      style={{ transform }}
    >
      <div className="flex h-[min(40rem,calc(100dvh-1rem))] flex-col border-4 border-b-0 border-night bg-night px-2 pt-2 shadow-[6px_0_0_var(--night)]">
        <div className="flex min-h-0 flex-1 flex-col border-2 border-b-0 border-night bg-cream">
          <button
            ref={barraRef}
            type="button"
            aria-expanded={abierto}
            onClick={() => (abierto ? s().cerrarTelefono() : llamada ? s().atenderLlamada() : s().abrirTelefono())}
            className="sky-sunset flex h-8 shrink-0 items-center justify-between gap-2 px-2 font-mono text-[11px] text-night"
          >
            <span className="flex items-center gap-1">
              Vice Móvil
              {!abierto && (
                <kbd className="border border-night bg-pink px-1 font-bold text-cream pointer-coarse:hidden" aria-hidden="true">
                  T
                </kbd>
              )}
            </span>
            <span className="truncate">{emisora ? `♪ ${emisora.nombre}` : ''}</span>
            <span className="flex items-center gap-1">
              {sinLeer > 0 && (
                <span className="border border-night bg-pink px-1 font-bold text-cream">
                  {sinLeer}
                  <span className="sr-only"> mensajes sin leer</span>
                </span>
              )}
              {clock ? hhmm(minutos) : ''}
            </span>
          </button>

          {!abierto && llamada && (
            <div role="alert" className="grid shrink-0 gap-2 border-b-2 border-night bg-sand p-2">
              <p className="font-mono text-xs">
                Llamada entrante · <span className="font-display text-base uppercase">Tito</span>
              </p>
              <div className="flex gap-2">
                <button type="button" onClick={() => s().atenderLlamada()} className={`${principal} llamada-vibra bg-teal text-cream`}>
                  Atender <span className="pointer-coarse:hidden">(T)</span>
                </button>
                <button type="button" onClick={() => s().cortarLlamada()} className={boton}>
                  Cortar
                </button>
              </div>
            </div>
          )}
          {!abierto && !llamada && notificando && notificacion && (
            <button
              type="button"
              aria-live="polite"
              onClick={() => s().abrirTelefono(notificacion.de === 'Tito' ? 'mensajes' : notificacion.de === 'Álbum' ? 'figuritas' : null)}
              className="grid shrink-0 gap-0.5 border-b-2 border-night bg-sand p-2 text-left"
            >
              <span className="font-display text-sm uppercase leading-none">{notificacion.de}</span>
              <span className="line-clamp-2 text-sm leading-snug">{notificacion.texto}</span>
            </button>
          )}

          <div inert={!abierto} className="flex min-h-0 flex-1 flex-col">
            <div className="flex shrink-0 items-center gap-2 border-b-2 border-night px-3 py-2">
              {app !== null && (
                <button type="button" onClick={() => s().abrirTelefono(null)} className="font-mono text-xs underline underline-offset-4">
                  ← Inicio
                </button>
              )}
              <h2 id={titleId} tabIndex={-1} className="min-w-0 flex-1 truncate font-display text-xl uppercase leading-none outline-none">
                {app === null ? 'Teléfono' : TITULOS[app]}
              </h2>
              <button type="button" onClick={() => s().cerrarTelefono()} className="font-mono text-xs underline underline-offset-4">
                Cerrar <span aria-hidden="true">(T)</span>
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-3">
              {app === null ? (
                <ul className="grid grid-cols-3 gap-3">
                  {APPS.filter((a) => a.id !== 'mapa' || hasMap).map((a) => {
                    const badge =
                      a.id === 'mensajes' && sinLeer > 0 ? String(sinLeer) : a.id === 'figuritas' ? `${figuritas.length}/${STICKERS.length}` : null;
                    return (
                      <li key={a.id}>
                        <button type="button" onClick={() => abrirApp(a.id)} className="relative grid w-full justify-items-center gap-1">
                          <span className="grid size-14 place-content-center border-2 border-night shadow-[2px_2px_0_var(--night)]" style={{ background: a.fondo }}>
                            <PixelIcon icono={ICONOS[a.id]} color={a.tinta} />
                          </span>
                          <span className="font-mono text-[11px]">{a.nombre}</span>
                          {badge && (
                            <span className="absolute -top-1 right-0 border-2 border-night bg-pink px-1 font-mono text-[10px] font-bold text-cream">
                              {badge}
                              {a.id === 'mensajes' && <span className="sr-only"> sin leer</span>}
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                contenidoApp
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
