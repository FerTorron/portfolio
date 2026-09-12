/*
 * Semáforos de Vice Aires. Cada cruce tiene dos fases que nunca están en verde a la
 * vez: la avenida y la calle transversal, con los peatones que cruzan la avenida.
 * El rojo de la avenida es largo: después del verde de la transversal quedan unos
 * segundos de rojo para todos, así termina de salir quien ya arrancó a cruzar.
 * Lógica pura, testeada en signals.test.ts.
 */

export type LightState = 'verde' | 'amarillo' | 'rojo';
export type SignalPhase = 'avenida' | 'transversal';

export const LIGHT_CYCLE = { verde: 12, amarillo: 2.5, rojo: 17.5 } as const;
export const LIGHT_PERIOD = LIGHT_CYCLE.verde + LIGHT_CYCLE.amarillo + LIGHT_CYCLE.rojo;

/** Dentro del rojo de la avenida (14,5 a 32 s): verde y amarillo de la transversal. */
const CROSS_GREEN = [15.5, 20.5] as const;
const CROSS_AMBER = [20.5, 22] as const;
/** Los peatones arrancan con el rojo de la avenida; después solo si les alcanza el tiempo. */
const WALK = [14.5, 24] as const;

export const signalCycleTime = (timeSeconds: number, offset: number) =>
  (((timeSeconds + offset) % LIGHT_PERIOD) + LIGHT_PERIOD) % LIGHT_PERIOD;

export function vehicleLight(timeSeconds: number, offset: number): LightState {
  const t = signalCycleTime(timeSeconds, offset);
  if (t < LIGHT_CYCLE.verde) return 'verde';
  if (t < LIGHT_CYCLE.verde + LIGHT_CYCLE.amarillo) return 'amarillo';
  return 'rojo';
}

export function crossLight(timeSeconds: number, offset: number): LightState {
  const t = signalCycleTime(timeSeconds, offset);
  if (t >= CROSS_GREEN[0] && t < CROSS_GREEN[1]) return 'verde';
  if (t >= CROSS_AMBER[0] && t < CROSS_AMBER[1]) return 'amarillo';
  return 'rojo';
}

export const signalState = (phase: SignalPhase, timeSeconds: number, offset: number) =>
  phase === 'avenida' ? vehicleLight(timeSeconds, offset) : crossLight(timeSeconds, offset);

export function pedestriansMayCross(timeSeconds: number, offset: number) {
  const t = signalCycleTime(timeSeconds, offset);
  return t >= WALK[0] && t < WALK[1];
}

/** Segundos hasta que la avenida vuelve a tener verde (0 si ya lo tiene). */
export function secondsToAvenueGreen(timeSeconds: number, offset: number) {
  const t = signalCycleTime(timeSeconds, offset);
  return t < LIGHT_CYCLE.verde ? 0 : LIGHT_PERIOD - t;
}
