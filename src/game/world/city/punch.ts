/*
 * Piñas: a quién le pega el jugador y qué dice el que la recibe. Lógica pura, testeada
 * en punch.test.ts. La idea vino de alguien que probó Vice Aires y preguntó si se le
 * podía pegar a la gente: ahora sí (y la gente se levanta y sale corriendo).
 */

/** Hasta dónde llega la piña desde el centro del jugador. */
export const PUNCH_REACH = 1.7;
/** Más cerca que esto le pega aunque no lo esté mirando de frente. */
const POINT_BLANK = 0.75;
/** Coseno del ángulo máximo entre hacia dónde mira y el otro (unos 65°). */
const CONE = 0.42;
/** Segundos sentado en el piso y después corriendo asustado. */
export const DOWN_SECONDS = 2.4;
export const SCARED_SECONDS = 4;
/** En el modo Martín: lo que queda en el piso antes de irse en una nube de humo. */
export const DEAD_SECONDS = 1.1;
/** Corriendo asustado va bastante más rápido. */
export const SCARED_SPEED = 2.3;

export interface PunchTarget {
  x: number;
  z: number;
}

/**
 * El más cercano al que le llega la piña, mirando hacia (dirX, dirZ) desde (x, z):
 * adelante dentro del cono, o pegado al jugador. -1 si no hay nadie.
 */
export function pickTarget(x: number, z: number, dirX: number, dirZ: number, targets: readonly PunchTarget[]) {
  let best = -1;
  let bestDistance = Infinity;
  const length = Math.hypot(dirX, dirZ) || 1;
  targets.forEach((target, i) => {
    const dx = target.x - x;
    const dz = target.z - z;
    const distance = Math.hypot(dx, dz);
    if (distance > PUNCH_REACH || distance >= bestDistance) return;
    const facing = distance < 1e-6 ? 1 : (dx * dirX + dz * dirZ) / (distance * length);
    if (distance > POINT_BLANK && facing < CONE) return;
    best = i;
    bestDistance = distance;
  });
  return best;
}

/** Lo que dice el que la recibe: dos renglones de la fuente pixel. */
export const REACTIONS: readonly (readonly [string, string])[] = [
  ['¡AY!', '¿QUÉ TE PASA?'],
  ['¡CHE!', '¿ESTÁS LOCO?'],
  ['¡MI LOMO!', 'VOY AL KINE.'],
  ['¡ANIMAL!', 'LLAMO A LA POLI.'],
  ['¡AUCH!', 'ME VOY CORRIENDO.'],
  ['¿QUÉ HACÉS?', '¡SOCORRO!'],
];
/** Lo que dice Tito: el guía no se lo esperaba. */
export const TITO_REACTION: readonly [string, string] = ['¡EY! SOY TITO,', 'TU GUÍA. NO ME PEGUES.'];
/** Todas las páginas del globo: las reacciones y al final la de Tito. */
export const REACTION_PAGES = [...REACTIONS, TITO_REACTION] as const;
export const TITO_PAGE = REACTIONS.length;

/** La frase de la piña número `count`: van rotando, así no se repite seguida. */
export const reactionFor = (count: number) => ((count % REACTIONS.length) + REACTIONS.length) % REACTIONS.length;
