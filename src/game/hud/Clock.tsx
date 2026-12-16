import { useEffect, useId, useState } from 'react';
import type { DayClock } from '@/game/world/day-clock';
import { periodAt } from '@/game/world/daylight';
import type { Clima, Weather } from '@/game/world/weather';

interface Props {
  clock: DayClock;
  weather: Weather;
}

const CLIMAS: readonly { valor: Clima; label: string }[] = [
  { valor: 'despejado', label: 'Despejado' },
  { valor: 'lluvia', label: 'Lluvia' },
];

const VELOCIDADES = [
  { valor: 1, label: 'Real' },
  { valor: 60, label: 'x60' },
  { valor: 720, label: 'x720' },
] as const;

const ATAJOS = [
  { label: 'Amanecer', minutos: 6 * 60 + 30 },
  { label: 'Mediodía', minutos: 13 * 60 },
  { label: 'Golden', minutos: 18 * 60 },
  { label: 'Noche', minutos: 23 * 60 },
] as const;

const boton = 'border-2 border-night bg-cream px-2 py-0.5 font-mono text-xs text-night aria-pressed:bg-pink aria-pressed:text-cream';

function Icono({ noche }: { noche: boolean }) {
  // Sol y luna de 8×8 píxeles.
  return (
    <svg viewBox="0 0 8 8" className="size-6 shrink-0" shapeRendering="crispEdges" aria-hidden="true">
      {noche ? (
        <path d="M3 0h3v1h1v1h1v4H7v1H6v1H3V7H2V6H1V2h1V1h1zM3 2v4h1v1h2V6H5V5H4V2z" fill="var(--sky)" stroke="none" />
      ) : (
        <>
          <rect x="2" y="2" width="4" height="4" fill="var(--amber)" />
          <rect x="3" y="0" width="2" height="1" fill="var(--orange)" />
          <rect x="3" y="7" width="2" height="1" fill="var(--orange)" />
          <rect x="0" y="3" width="1" height="2" fill="var(--orange)" />
          <rect x="7" y="3" width="1" height="2" fill="var(--orange)" />
        </>
      )}
    </svg>
  );
}

/** Reloj arriba a la derecha: la luz de la ciudad sigue esta hora. Se despliega para jugar con ella. */
export default function Clock({ clock, weather }: Props) {
  const [minutos, setMinutos] = useState(() => Math.floor(clock.minutes()));
  const [clima, setClima] = useState<Clima>(weather.clima);
  const [velocidad, setVelocidad] = useState(clock.speed);
  const [enVivo, setEnVivo] = useState(true);
  const [abierto, setAbierto] = useState(false);
  const panelId = useId();

  useEffect(() => {
    const leer = () => {
      setMinutos(Math.floor(clock.minutes()));
      setVelocidad(clock.speed);
      setEnVivo(clock.isLive());
      setClima(weather.clima);
    };
    leer();
    const timer = window.setInterval(leer, 250);
    return () => window.clearInterval(timer);
  }, [clock, weather]);

  const hora = `${String(Math.floor(minutos / 60)).padStart(2, '0')}:${String(minutos % 60).padStart(2, '0')}`;
  const periodo = periodAt(minutos / 60);
  const noche = periodo === 'Noche' || periodo === 'Blue hour';
  // Atardecer, golden hour y amanecer siguen con sol.
  const mover = (nuevos: number) => {
    clock.setMinutes(nuevos);
    setMinutos(Math.floor(clock.minutes()));
    setEnVivo(clock.isLive());
  };

  return (
    <div className="pointer-events-auto w-40 border-2 border-night bg-cream p-2 text-night shadow-[4px_4px_0_var(--night)] sm:w-64 sm:p-3 bajo:w-40! bajo:p-1.5!">
      <button
        type="button"
        aria-expanded={abierto}
        aria-controls={panelId}
        onClick={() => setAbierto((a) => !a)}
        className="flex w-full items-center gap-2 text-left"
      >
        <Icono noche={noche} />
        <span className="font-display text-2xl leading-none">
          <span className="sr-only">Hora del juego: </span>
          {hora}
        </span>
        <span className="min-w-0 flex-1 truncate font-mono text-xs">{periodo}</span>
        <span aria-hidden="true" className="font-mono text-xs">
          {abierto ? '▲' : '▼'}
        </span>
      </button>

      {abierto && (
        <div id={panelId} className="mt-3 grid gap-2">
          <input
            type="range"
            min={0}
            max={24 * 60 - 1}
            step={1}
            value={minutos}
            onChange={(event) => mover(Number(event.target.value))}
            aria-label="Hora del día"
            aria-valuetext={`${hora}, ${periodo}`}
            className="w-full accent-pink"
          />
          <div className="flex flex-wrap gap-1">
            <button type="button" onClick={() => mover(clock.minutes() - 60)} className={boton}>
              −1 h
            </button>
            <button type="button" onClick={() => mover(clock.minutes() + 60)} className={boton}>
              +1 h
            </button>
            {VELOCIDADES.map((v) => (
              <button
                key={v.valor}
                type="button"
                aria-pressed={velocidad === v.valor}
                onClick={() => {
                  clock.setSpeed(v.valor);
                  setVelocidad(v.valor);
                  setEnVivo(clock.isLive());
                }}
                className={boton}
              >
                {v.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-1">
            {ATAJOS.map((atajo) => (
              <button key={atajo.label} type="button" onClick={() => mover(atajo.minutos)} className={boton}>
                {atajo.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Clima">
            <span className="font-mono text-xs">Clima:</span>
            {CLIMAS.map((c) => (
              <button
                key={c.valor}
                type="button"
                aria-pressed={clima === c.valor}
                onClick={() => {
                  weather.set(c.valor);
                  setClima(c.valor);
                }}
                className={boton}
              >
                {c.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={enVivo}
            onClick={() => {
              clock.syncToNow();
              setVelocidad(1);
              setMinutos(Math.floor(clock.minutes()));
              setEnVivo(true);
            }}
            className="border-2 border-night bg-amber px-2 py-1 font-display text-sm uppercase text-night shadow-[3px_3px_0_var(--night)] disabled:opacity-50 disabled:shadow-none"
          >
            {enVivo ? 'En hora real' : 'Volver a la hora real'}
          </button>
        </div>
      )}
    </div>
  );
}
