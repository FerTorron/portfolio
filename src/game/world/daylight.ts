import type { Palette, PaletteToken } from '@/game/core/palette';

/*
 * Luz según la hora del día. Keyframes con colores de la paleta (tokens o mezclas de
 * dos tokens) interpolados en línea recta; las 18 h reproducen el look ajustado de la
 * ciudad (golden hour). De noche la luz direccional hace de luna: la escena sigue con
 * exactamente un sol y una hemisférica. Lógica pura, testeada en daylight.test.ts.
 */

type Mix = PaletteToken | readonly [PaletteToken, PaletteToken, number];

interface Keyframe {
  hour: number;
  elevation: number;
  azimuth: number;
  sun: Mix;
  intensity: number;
  fillIntensity: number;
  fillSky: Mix;
  fillGround: Mix;
  fog: Mix;
  sky: readonly [Mix, Mix, Mix, Mix];
  /** 0 de día, 1 de noche: prende ventanas y faroles. */
  night: number;
}

export interface Daylight {
  hours: number;
  elevation: number;
  azimuth: number;
  sunColor: string;
  intensity: number;
  fillIntensity: number;
  fillSky: string;
  fillGround: string;
  fog: string;
  sky: readonly [string, string, string, string];
  night: number;
}

const NIGHT: Omit<Keyframe, 'hour'> = {
  elevation: 50,
  azimuth: 250,
  sun: ['sky', 'violet', 0.35],
  intensity: 2.4,
  fillIntensity: 1.7,
  fillSky: 'violet',
  fillGround: 'panel',
  fog: 'panel',
  sky: ['night', 'night', 'panel', 'violet'],
  night: 1,
};

/** El look ajustado de la ciudad (ver city.ts): 18 h. */
const GOLDEN: Omit<Keyframe, 'hour'> = {
  elevation: 32,
  azimuth: 20,
  sun: ['orange', 'cream', 0.35],
  intensity: 6,
  fillIntensity: 2.3,
  fillSky: 'sky',
  fillGround: 'peach',
  fog: 'orange',
  sky: ['violet', 'pink', 'orange', 'amber'],
  night: 0,
};

const KEYFRAMES: readonly Keyframe[] = [
  { hour: 0, ...NIGHT },
  { hour: 5, ...NIGHT },
  // El cambio de luna a sol pasa con la luz casi apagada: no se ve a las sombras girar.
  {
    hour: 5.75,
    elevation: 20,
    azimuth: 215,
    sun: ['sky', 'violet', 0.35],
    intensity: 0.5,
    fillIntensity: 1.7,
    fillSky: 'violet',
    fillGround: 'coral',
    fog: 'violet',
    sky: ['panel', 'violet', 'pink', 'coral'],
    night: 0.8,
  },
  {
    hour: 6.5,
    elevation: 5,
    azimuth: 175,
    sun: ['pink', 'orange', 0.5],
    intensity: 3.5,
    // Con el sol tan bajo el piso casi no recibe luz directa: el relleno hace el amanecer.
    fillIntensity: 2.2,
    fillSky: ['violet', 'peach', 0.5],
    fillGround: 'peach',
    fog: 'coral',
    sky: ['violet', 'pink', 'orange', 'amber'],
    night: 0.25,
  },
  {
    hour: 8.5,
    elevation: 30,
    azimuth: 150,
    sun: ['amber', 'cream', 0.6],
    intensity: 5.5,
    fillIntensity: 2.2,
    fillSky: 'sky',
    fillGround: 'peach',
    fog: 'sand',
    sky: ['sky', 'sky', 'sand', 'cream'],
    night: 0,
  },
  {
    hour: 13,
    elevation: 62,
    azimuth: 95,
    sun: 'cream',
    // Con el sol alto el piso recibe casi toda la luz: más intensidad lo lava.
    intensity: 4.4,
    fillIntensity: 2.2,
    fillSky: 'sky',
    fillGround: 'sand',
    fog: 'cream',
    sky: ['sky', 'sky', 'sky', 'cream'],
    night: 0,
  },
  {
    hour: 16,
    elevation: 44,
    azimuth: 45,
    sun: ['orange', 'cream', 0.55],
    intensity: 6,
    fillIntensity: 2.3,
    fillSky: 'sky',
    fillGround: 'peach',
    fog: 'amber',
    sky: ['sky', 'sky', 'amber', 'orange'],
    night: 0,
  },
  { hour: 18, ...GOLDEN },
  {
    hour: 19.5,
    elevation: 9,
    azimuth: 8,
    sun: ['coral', 'pink', 0.4],
    intensity: 4,
    fillIntensity: 1.9,
    fillSky: 'violet',
    fillGround: 'coral',
    fog: 'pink',
    sky: ['violet', 'violet', 'pink', 'coral'],
    night: 0.35,
  },
  // Blue hour: el sol ya se fue y la luna todavía no manda.
  {
    hour: 20.25,
    elevation: 20,
    azimuth: 300,
    sun: ['sky', 'violet', 0.35],
    intensity: 0.6,
    fillIntensity: 1.8,
    fillSky: 'violet',
    fillGround: 'panel',
    fog: 'violet',
    sky: ['night', 'violet', 'violet', 'pink'],
    night: 0.8,
  },
  { hour: 21, ...NIGHT },
  { hour: 24, ...NIGHT },
];

const wrapHours = (hours: number) => ((hours % 24) + 24) % 24;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Interpola ángulos por el camino corto (8° → 300° pasa por 0°, no por 150°). */
function lerpAngle(a: number, b: number, t: number) {
  const delta = ((((b - a) % 360) + 540) % 360) - 180;
  return (((a + delta * t) % 360) + 360) % 360;
}

function rgb(hex: string): [number, number, number] {
  const value = Number.parseInt(hex.trim().replace('#', ''), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

const toHex = ([r, g, b]: readonly number[]) =>
  `#${[r, g, b].map((c) => Math.round(Math.min(255, Math.max(0, c ?? 0))).toString(16).padStart(2, '0')).join('')}`;

function resolve(mix: Mix, p: Palette): [number, number, number] {
  if (typeof mix === 'string') return rgb(p[mix]);
  const [a, b, t] = mix;
  const ca = rgb(p[a]);
  const cb = rgb(p[b]);
  return [lerp(ca[0], cb[0], t), lerp(ca[1], cb[1], t), lerp(ca[2], cb[2], t)];
}

function lerpColor(a: Mix, b: Mix, t: number, p: Palette) {
  const ca = resolve(a, p);
  const cb = resolve(b, p);
  return toHex([lerp(ca[0], cb[0], t), lerp(ca[1], cb[1], t), lerp(ca[2], cb[2], t)]);
}

export function daylightAt(hours: number, p: Palette): Daylight {
  const h = wrapHours(hours);
  let index = 0;
  while (index < KEYFRAMES.length - 2 && (KEYFRAMES[index + 1]?.hour ?? 24) <= h) index++;
  const a = KEYFRAMES[index] ?? KEYFRAMES[0];
  const b = KEYFRAMES[index + 1] ?? a;
  if (!a || !b) throw new Error('Faltan keyframes de luz');
  const t = b.hour === a.hour ? 0 : (h - a.hour) / (b.hour - a.hour);
  return {
    hours: h,
    elevation: lerp(a.elevation, b.elevation, t),
    azimuth: lerpAngle(a.azimuth, b.azimuth, t),
    sunColor: lerpColor(a.sun, b.sun, t, p),
    intensity: lerp(a.intensity, b.intensity, t),
    fillIntensity: lerp(a.fillIntensity, b.fillIntensity, t),
    fillSky: lerpColor(a.fillSky, b.fillSky, t, p),
    fillGround: lerpColor(a.fillGround, b.fillGround, t, p),
    fog: lerpColor(a.fog, b.fog, t, p),
    sky: [
      lerpColor(a.sky[0], b.sky[0], t, p),
      lerpColor(a.sky[1], b.sky[1], t, p),
      lerpColor(a.sky[2], b.sky[2], t, p),
      lerpColor(a.sky[3], b.sky[3], t, p),
    ],
    night: lerp(a.night, b.night, t),
  };
}

/** Nombre del momento del día para el reloj. */
export function periodAt(hours: number) {
  const h = wrapHours(hours);
  if (h < 5.5) return 'Noche';
  if (h < 7.5) return 'Amanecer';
  if (h < 11.5) return 'Mañana';
  if (h < 15) return 'Mediodía';
  if (h < 17.5) return 'Tarde';
  if (h < 19) return 'Golden hour';
  if (h < 20) return 'Atardecer';
  if (h < 21) return 'Blue hour';
  return 'Noche';
}

/** El cielo es un div detrás del canvas: el mismo degradé de cuatro paradas que --sunset. */
export const skyGradient = (sky: Daylight['sky']) =>
  `linear-gradient(180deg, ${sky[0]} 0%, ${sky[1]} 38%, ${sky[2]} 72%, ${sky[3]} 100%)`;
