/*
 * Clima del juego: despejado o lluvia, elegido desde el panel del reloj. La intensidad
 * va de a poco hacia el objetivo, así la luz, el piso mojado, el sonido y el tránsito
 * cambian suave. Lógica pura, testeada en weather.test.ts.
 */

export type Clima = 'despejado' | 'lluvia';

/** Segundos para pasar de despejado a lluvia plena (o al revés). */
export const WEATHER_RAMP = 4;

export class Weather {
  /** 0 despejado, 1 lluvia plena. */
  intensity = 0;
  private goal: Clima = 'despejado';

  get clima(): Clima {
    return this.goal;
  }

  set(clima: Clima) {
    this.goal = clima;
  }

  update(deltaSeconds: number) {
    const target = this.goal === 'lluvia' ? 1 : 0;
    const step = Math.max(0, deltaSeconds) / WEATHER_RAMP;
    this.intensity = target > this.intensity ? Math.min(target, this.intensity + step) : Math.max(target, this.intensity - step);
  }
}
