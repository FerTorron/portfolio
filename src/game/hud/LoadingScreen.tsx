import { useEffect, useState } from "react";
import { sinTeclado } from "./TouchControls";

interface Props {
  visible: boolean;
}

const CONSEJOS = [
  "Tocá T para abrir el teléfono.",
  "En las paradas del colectivo está el Recorrido rápido.",
  "Hay 12 figuritas escondidas por la ciudad.",
  "N cambia la radio: suenan emisoras de verdad.",
  "Shift para correr, R para girar la cámara.",
  "El subte del Obelisco te deja en la costanera.",
] as const;

/** Los mismos consejos sin teclas, para el celular. */
const CONSEJOS_TACTIL: Record<(typeof CONSEJOS)[number], string> = {
  "Tocá T para abrir el teléfono.": "El botón Teléfono abre el teléfono.",
  "En las paradas del colectivo está el Recorrido rápido.":
    "En las paradas del colectivo está el Recorrido rápido.",
  "Hay 12 figuritas escondidas por la ciudad.":
    "Hay 12 figuritas escondidas por la ciudad.",
  "N cambia la radio: suenan emisoras de verdad.":
    "En el teléfono hay radio con emisoras de verdad.",
  "Shift para correr, R para girar la cámara.":
    "Llevá el joystick hasta el borde para correr.",
  "El subte del Obelisco te deja en la costanera.":
    "El subte del Obelisco te deja en la costanera.",
};

/** Edificios del horizonte: x, ancho y alto en píxeles del dibujo de 160×44. */
const EDIFICIOS = [
  [0, 14, 18],
  [13, 10, 26],
  [22, 16, 14],
  [37, 9, 30],
  [45, 14, 20],
  [96, 12, 24],
  [107, 16, 16],
  [122, 9, 32],
  [130, 14, 21],
  [143, 17, 27],
] as const;

/** Horizonte de Vice Aires en pixel art: edificios con ventanas prendidas, el Obelisco y palmeras. */
function Horizonte() {
  return (
    <svg
      viewBox="0 0 160 44"
      preserveAspectRatio="xMidYMax meet"
      className="h-full w-full"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      {EDIFICIOS.map(([x, w, h]) => (
        <g key={x}>
          <rect x={x} y={44 - h} width={w} height={h} fill="var(--panel)" />
          {Array.from({ length: Math.floor((h - 4) / 4) }, (_, row) =>
            Array.from({ length: Math.floor((w - 2) / 3) }, (_, col) =>
              (row * 7 + col * 3 + x) % 5 === 0 ? (
                <rect
                  key={`${row}-${col}`}
                  x={x + 2 + col * 3}
                  y={44 - h + 3 + row * 4}
                  width={1}
                  height={2}
                  fill="var(--amber)"
                />
              ) : null,
            ),
          )}
        </g>
      ))}
      {/* El Obelisco, en el medio. */}
      <rect x="77" y="12" width="6" height="32" fill="var(--line)" />
      <rect x="78" y="8" width="4" height="4" fill="var(--line)" />
      <rect x="79" y="5" width="2" height="3" fill="var(--line)" />
      <rect x="82" y="12" width="1" height="32" fill="var(--night)" />
      {/* Palmeras. */}
      {[64, 70, 90, 97].map((x, i) => (
        <g key={x}>
          <rect
            x={x}
            y={28 - (i % 2) * 3}
            width="1"
            height={16 + (i % 2) * 3}
            fill="var(--night)"
          />
          <rect
            x={x - 3}
            y={27 - (i % 2) * 3}
            width="7"
            height="1"
            fill="var(--night)"
          />
          <rect
            x={x - 2}
            y={26 - (i % 2) * 3}
            width="5"
            height="1"
            fill="var(--night)"
          />
          <rect
            x={x - 4}
            y={28 - (i % 2) * 3}
            width="2"
            height="1"
            fill="var(--night)"
          />
          <rect
            x={x + 3}
            y={28 - (i % 2) * 3}
            width="2"
            height="1"
            fill="var(--night)"
          />
        </g>
      ))}
      <rect x="0" y="42" width="160" height="2" fill="var(--night)" />
    </svg>
  );
}

/**
 * Pantalla de carga. La misma marca se usa como fallback estático de Astro mientras
 * baja el JS del juego, así no hay salto entre los dos. Con JS, los consejos van rotando.
 */
export default function LoadingScreen({ visible }: Props) {
  const [consejo, setConsejo] = useState(0);
  // Se decide ya montado: esta pantalla también se usa como fallback estático, sin window.
  const [tactil, setTactil] = useState(false);
  useEffect(() => setTactil(sinTeclado()), []);
  useEffect(() => {
    if (!visible) return;
    const timer = window.setInterval(
      () => setConsejo((c) => (c + 1) % CONSEJOS.length),
      2600,
    );
    return () => window.clearInterval(timer);
  }, [visible]);

  return (
    <div
      aria-hidden={!visible}
      className={`sky-sunset fixed inset-0 z-50 overflow-hidden transition-opacity duration-500 [transition-timing-function:steps(5,end)] ${visible ? "opacity-100" : "pointer-events-none opacity-0"}`}
    >
      <div className="absolute inset-x-0 bottom-0 h-[38vh] min-h-40">
        <Horizonte />
      </div>
      {/* Un colectivo que cruza por la avenida, abajo de todo. */}
      <div
        className="carga-colectivo absolute bottom-[1.5vh] left-0"
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 24 9"
          className="h-6 sm:h-8"
          shapeRendering="crispEdges"
        >
          <rect x="0" y="0" width="24" height="7" fill="var(--night)" />
          <rect x="1" y="1" width="22" height="5" fill="var(--teal)" />
          <rect x="1" y="4" width="22" height="1" fill="var(--pink)" />
          {[3, 7, 11, 15].map((x) => (
            <rect
              key={x}
              x={x}
              y="2"
              width="3"
              height="2"
              fill="var(--amber)"
            />
          ))}
          <rect x="20" y="2" width="2" height="3" fill="var(--cream)" />
          <rect x="4" y="6" width="3" height="3" fill="var(--night)" />
          <rect x="17" y="6" width="3" height="3" fill="var(--night)" />
        </svg>
      </div>
      <div className="relative grid h-full place-content-center gap-6 p-8 pb-[34vh] text-center">
        <p className="font-display text-6xl uppercase leading-none text-cream drop-shadow-[4px_4px_0_var(--night)] sm:text-8xl">
          Vice Aires
        </p>
        <div className="mx-auto h-6 w-64 border-4 border-night bg-cream p-0.5">
          <div className="loading-bar h-full bg-pink" />
        </div>
        <p className="font-mono text-sm text-night">Cargando la 9 de Julio…</p>
        <p
          key={consejo}
          className="hud-pop-in mx-auto max-w-sm border-2 border-night bg-cream px-3 py-1 font-mono text-xs text-night shadow-[3px_3px_0_var(--night)]"
        >
          {tactil
            ? CONSEJOS_TACTIL[CONSEJOS[consejo] ?? CONSEJOS[0]]
            : CONSEJOS[consejo]}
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
