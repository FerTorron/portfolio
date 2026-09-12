/*
 * Cuánto tránsito y cuánta gente hay en la calle según la hora (0 a 24): la fracción de
 * vehículos y de peatones que circulan. Lógica pura, testeada en street-rhythm.test.ts.
 */

type HourCurve = readonly (readonly [number, number])[];

/** De madrugada, un cuarto; las horas pico de las 9 y las 18, todo. */
const TRAFFIC_BY_HOUR: HourCurve = [
  [0, 0.35],
  [4, 0.25],
  [7, 0.8],
  [9, 1],
  [13, 0.85],
  [18, 1],
  [21, 0.7],
  [24, 0.35],
];

/** La gente duerme más que los autos: a las 3, muy poca; de mediodía a la tarde, toda. */
const CROWD_BY_HOUR: HourCurve = [
  [0, 0.3],
  [3, 0.15],
  [6, 0.35],
  [9, 0.9],
  [12, 1],
  [19, 1],
  [22, 0.6],
  [24, 0.3],
];

/** Repartidores: pocos a la mañana, un pico al mediodía y el grueso a la noche. */
const DELIVERY_BY_HOUR: HourCurve = [
  [0, 0.8],
  [3, 0.45],
  [6, 0.15],
  [11, 0.35],
  [13, 0.75],
  [16, 0.35],
  [20, 0.8],
  [22, 1],
  [24, 0.8],
];

function atHour(curve: HourCurve, hours: number) {
  const h = ((hours % 24) + 24) % 24;
  for (let i = 1; i < curve.length; i++) {
    const [h1, v1] = curve[i] ?? [24, 1];
    const [h0, v0] = curve[i - 1] ?? [0, 1];
    if (h <= h1) return v0 + ((v1 - v0) * (h - h0)) / (h1 - h0);
  }
  return curve[0]?.[1] ?? 1;
}

export const trafficDensity = (hours: number) => atHour(TRAFFIC_BY_HOUR, hours);
export const crowdDensity = (hours: number) => atHour(CROWD_BY_HOUR, hours);
export const deliveryDensity = (hours: number) => atHour(DELIVERY_BY_HOUR, hours);
