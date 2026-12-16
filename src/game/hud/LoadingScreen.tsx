import { useEffect, useState } from 'react';
import { sinTeclado } from './TouchControls';
import './LoadingScreen.css';

interface Props {
  visible: boolean;
}

const CONSEJOS = [
  'Tocá T para abrir el teléfono.',
  'En las paradas del colectivo está el Recorrido rápido.',
  'Hay 12 figuritas escondidas por la ciudad.',
  'N cambia la radio: suenan emisoras de verdad.',
  'Shift para correr, R para girar la cámara.',
  'El subte del Obelisco te deja en la costanera.',
  'Espacio para pegarle a la gente. Se levantan solos.',
] as const;

/** Los mismos consejos sin teclas, para el celular. */
const CONSEJOS_TACTIL = [
  'El botón Teléfono abre el teléfono.',
  'En las paradas del colectivo está el Recorrido rápido.',
  'Hay 12 figuritas escondidas por la ciudad.',
  'En el teléfono hay radio con emisoras de verdad.',
  'Llevá el joystick hasta el borde para correr.',
  'El subte del Obelisco te deja en la costanera.',
  'El botón Piña le pega a la gente. Se levantan solos.',
] as const;

/** Lo que "se está haciendo" mientras baja el juego. No es un porcentaje: no lo hay. */
const TAREAS = [
  'Cargando la 9 de Julio',
  'Pintando las fachadas',
  'Plantando palmeras',
  'Soltando los colectivos',
  'Prendiendo el neón',
  'Escondiendo figuritas',
] as const;

/* Escena de 320×120 unidades (1 unidad = 1 píxel del dibujo). El horizonte está en y=88. */
const W = 320;
const HORIZONTE = 88;

/** Edificios: x, ancho, alto. Los lejanos van en violeta translúcido, los cercanos en noche. */
const LEJOS = [
  [0, 22, 30], [20, 14, 44], [36, 26, 26], [64, 12, 50], [78, 22, 34], [104, 18, 40],
  [196, 16, 42], [214, 24, 30], [240, 12, 52], [254, 22, 36], [278, 16, 46], [296, 24, 32],
] as const;
const CERCA = [
  [0, 18, 22], [16, 14, 34], [32, 20, 18], [54, 12, 38], [68, 20, 26], [92, 14, 30], [108, 16, 20],
  [196, 14, 24], [212, 20, 36], [234, 12, 20], [248, 18, 30], [268, 14, 40], [284, 20, 24], [304, 16, 32],
] as const;
const PALMERAS = [128, 140, 180, 192, 6, 312] as const;

/** Un círculo de píxeles: filas de rectángulos (sin antialias). */
function circuloPx(cx: number, cy: number, r: number, fill: string, soloArriba = false) {
  const filas = [];
  for (let dy = -r; dy <= (soloArriba ? 0 : r); dy++) {
    const half = Math.floor(Math.sqrt(r * r - dy * dy));
    if (half > 0) filas.push(<rect key={dy} x={cx - half} y={cy + dy} width={half * 2} height={1} fill={fill} />);
  }
  return filas;
}

function Edificio({ x, w, h, fill, ventanas }: { x: number; w: number; h: number; fill: string; ventanas: boolean }) {
  const y = HORIZONTE - h;
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} fill={fill} />
      {ventanas && (
        <g className="carga-ventanas">
          {Array.from({ length: Math.floor((h - 5) / 5) }, (_, fila) =>
            Array.from({ length: Math.floor((w - 3) / 4) }, (_, col) =>
              (fila * 5 + col * 3 + x) % 4 === 0 ? (
                <rect key={`${fila}-${col}`} x={x + 2 + col * 4} y={y + 3 + fila * 5} width={2} height={2} fill="var(--amber)" />
              ) : null,
            ),
          )}
        </g>
      )}
    </g>
  );
}

function Palmera({ x, alto }: { x: number; alto: number }) {
  const top = HORIZONTE - alto;
  return (
    <g className="carga-palmera" fill="var(--night)">
      <rect x={x} y={top} width={2} height={alto} />
      <rect x={x - 7} y={top - 1} width={16} height={2} />
      <rect x={x - 9} y={top + 1} width={4} height={2} />
      <rect x={x + 7} y={top + 1} width={4} height={2} />
      <rect x={x - 11} y={top + 3} width={3} height={2} />
      <rect x={x + 10} y={top + 3} width={3} height={2} />
      <rect x={x - 4} y={top - 3} width={10} height={2} />
      <rect x={x - 1} y={top - 5} width={4} height={2} />
    </g>
  );
}

/** El colectivo porteño en rosa, turquesa y durazno, 30×13. */
function Colectivo() {
  return (
    <g className="carga-bus">
      <g className="carga-bus-salto">
        <rect x={0} y={HORIZONTE - 11} width={30} height={9} fill="var(--night)" />
        <rect x={1} y={HORIZONTE - 10} width={28} height={7} fill="var(--peach)" />
        <rect x={1} y={HORIZONTE - 6} width={28} height={2} fill="var(--pink)" />
        <rect x={1} y={HORIZONTE - 4} width={28} height={1} fill="var(--teal)" />
        {[3, 8, 13, 18].map((wx) => (
          <rect key={wx} x={wx} y={HORIZONTE - 9} width={4} height={3} fill="var(--line)" />
        ))}
        <rect x={24} y={HORIZONTE - 9} width={4} height={4} fill="var(--sky)" />
        <rect x={28} y={HORIZONTE - 5} width={1} height={1} fill="var(--amber)" />
      </g>
      <rect x={4} y={HORIZONTE - 3} width={5} height={4} fill="var(--night)" />
      <rect x={21} y={HORIZONTE - 3} width={5} height={4} fill="var(--night)" />
      <rect x={6} y={HORIZONTE - 2} width={1} height={1} fill="var(--cream)" />
      <rect x={23} y={HORIZONTE - 2} width={1} height={1} fill="var(--cream)" />
    </g>
  );
}

/** Atardecer sobre la costanera: sol, nubes, dos capas de edificios, el Obelisco, palmeras, el colectivo y el río. */
function Escena() {
  return (
    <svg viewBox={`0 0 ${W} 120`} preserveAspectRatio="xMidYMax slice" className="h-full w-full" shapeRendering="crispEdges" aria-hidden="true">
      {/* Sol bajo con un halo de dos anillos. */}
      <g className="carga-sol">
        <g opacity={0.35}>{circuloPx(160, HORIZONTE, 34, 'var(--orange)', true)}</g>
        {circuloPx(160, HORIZONTE, 28, 'var(--amber)', true)}
        {circuloPx(160, HORIZONTE, 22, 'var(--cream)', true)}
      </g>
      {/* Nubes planas que cruzan a saltos (el grupo mide dos anchos y se corre uno). */}
      <g className="carga-nubes" fill="var(--cream)" opacity={0.55}>
        {[0, W].map((ox) => (
          <g key={ox}>
            <rect x={ox + 20} y={22} width={46} height={3} />
            <rect x={ox + 30} y={19} width={22} height={3} />
            <rect x={ox + 150} y={12} width={60} height={3} />
            <rect x={ox + 166} y={9} width={26} height={3} />
            <rect x={ox + 250} y={30} width={40} height={3} />
          </g>
        ))}
      </g>
      <g opacity={0.55}>
        {LEJOS.map(([x, w, h]) => (
          <Edificio key={x} x={x} w={w} h={h} fill="var(--violet)" ventanas={false} />
        ))}
      </g>
      {CERCA.map(([x, w, h]) => (
        <Edificio key={x} x={x} w={w} h={h} fill="var(--panel)" ventanas />
      ))}
      {/* El Obelisco frente al sol. */}
      <g fill="var(--night)">
        <rect x={156} y={30} width={8} height={HORIZONTE - 30} />
        <rect x={157} y={26} width={6} height={4} />
        <rect x={158} y={23} width={4} height={3} />
        <rect x={159} y={21} width={2} height={2} />
        <rect x={150} y={HORIZONTE - 4} width={20} height={4} />
      </g>
      <rect x={161} y={34} width={1} height={HORIZONTE - 38} fill="var(--line)" />
      {PALMERAS.map((x, i) => (
        <Palmera key={x} x={x} alto={22 + (i % 3) * 5} />
      ))}
      {/* La costanera y el río con el reflejo del sol. */}
      <rect x={0} y={HORIZONTE} width={W} height={3} fill="var(--night)" />
      <rect x={0} y={HORIZONTE + 3} width={W} height={29} fill="var(--violet)" />
      <rect x={0} y={HORIZONTE + 10} width={W} height={22} fill="var(--line)" />
      <g className="carga-olas">
        {Array.from({ length: 9 }, (_, i) => {
          const ancho = 30 - i * 3;
          return <rect key={i} x={160 - ancho / 2 + ((i * 7) % 5) - 2} y={HORIZONTE + 4 + i * 3} width={ancho} height={1} fill={i < 4 ? 'var(--amber)' : 'var(--coral)'} />;
        })}
        {Array.from({ length: 14 }, (_, i) => (
          <rect key={`o${i}`} x={(i * 47) % (W + 8)} y={HORIZONTE + 6 + ((i * 5) % 20)} width={8} height={1} fill="var(--pink)" opacity={0.6} />
        ))}
      </g>
      <Colectivo />
    </svg>
  );
}

/**
 * Pantalla de carga. La misma marca se usa como fallback estático de Astro mientras
 * baja el JS del juego, así no hay salto entre los dos. Con JS, los consejos y las
 * tareas van rotando. No hay porcentaje real de carga: la barra es de "trabajando".
 */
export default function LoadingScreen({ visible }: Props) {
  const [consejo, setConsejo] = useState(0);
  const [tarea, setTarea] = useState(0);
  // Se decide ya montado: esta pantalla también se usa como fallback estático, sin window.
  const [tactil, setTactil] = useState(false);
  useEffect(() => setTactil(sinTeclado()), []);
  useEffect(() => {
    if (!visible) return;
    const consejos = window.setInterval(() => setConsejo((c) => (c + 1) % CONSEJOS.length), 3200);
    const tareas = window.setInterval(() => setTarea((t) => (t + 1) % TAREAS.length), 1400);
    return () => {
      window.clearInterval(consejos);
      window.clearInterval(tareas);
    };
  }, [visible]);

  return (
    <div
      aria-hidden={!visible}
      className={`sky-sunset fixed inset-0 z-50 overflow-hidden transition-opacity duration-500 [transition-timing-function:steps(5,end)] ${visible ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
    >
      <div className="absolute inset-x-0 bottom-0 h-[52vh] min-h-56">
        <Escena />
      </div>

      <div className="relative flex h-[48vh] min-h-72 flex-col items-center justify-end gap-4 px-6 pb-4 text-center">
        <p className="carga-titulo font-mono text-[11px] uppercase tracking-[0.3em] text-night">Buenos Aires × Miami</p>
        <p
          className="carga-titulo font-display text-[clamp(3.5rem,13vw,9.5rem)] uppercase leading-[0.85] text-cream [text-shadow:4px_4px_0_var(--pink),8px_8px_0_var(--night)]"
          style={{ animationDelay: '120ms' }}
        >
          Vice Aires
        </p>
        <p className="carga-titulo font-mono text-xs uppercase tracking-[0.2em] text-night" style={{ animationDelay: '240ms' }}>
          El portfolio jugable de Fernando Torrón
        </p>

        <div className="mt-2 flex flex-col items-center gap-2">
          <div className="flex gap-1 border-4 border-night bg-night p-1" aria-hidden="true">
            {Array.from({ length: 10 }, (_, i) => (
              <span key={i} className="carga-bloque block h-4 w-4 bg-amber sm:h-5 sm:w-5" style={{ animationDelay: `${i * 0.2}s` }} />
            ))}
          </div>
          <p className="font-mono text-sm text-night">{TAREAS[tarea]}…</p>
        </div>

        <p
          key={consejo}
          className="hud-pop-in max-w-sm border-2 border-night bg-cream px-3 py-1.5 font-mono text-xs text-night shadow-[3px_3px_0_var(--night)]"
        >
          <span className="mr-2 bg-pink px-1 text-cream">TIP</span>
          {(tactil ? CONSEJOS_TACTIL : CONSEJOS)[consejo]}
        </p>
      </div>

      {visible && (
        <span role="status" className="sr-only">
          Cargando Vice Aires
        </span>
      )}
    </div>
  );
}
