/*
 * Modo Martín: el código secreto del teléfono y las armas. Martín fue el entrevistador
 * que preguntó si se le podía pegar a la gente; con su nombre como código se prende un
 * modo con la ciudad en rojo y cuatro armas. Estilo dibujito: el que cae desaparece en
 * una nube de humo y aparece gente nueva lejos. Lógica pura, testeada en weapons.test.ts.
 */

export type Arma = 'puno' | 'pistola' | 'ak' | 'bazuca';
export const ARMAS: readonly Arma[] = ['puno', 'pistola', 'ak', 'bazuca'];

export interface Weapon {
  nombre: string;
  /** Segundos entre tiro y tiro. */
  cooldown: number;
  /** Tira solo mientras se mantiene apretado. */
  auto: boolean;
  /** Cómo pega: de cerca, con una bala que llega al toque o con un cohete que viaja y explota. */
  kind: 'cuerpo' | 'bala' | 'cohete';
  /** Hasta dónde llega. */
  range: number;
  /** Cuánto se abre el tiro a los costados (radianes, al azar en ± la mitad). */
  spread: number;
  /** Lo que dura la pose de tirar (brazo estirado). */
  pose: number;
}

export const WEAPONS: Record<Arma, Weapon> = {
  puno: { nombre: 'Puño', cooldown: 0.3, auto: false, kind: 'cuerpo', range: 1.7, spread: 0, pose: 0.3 },
  pistola: { nombre: 'Pistola', cooldown: 0.32, auto: false, kind: 'bala', range: 16, spread: 0.03, pose: 0.2 },
  ak: { nombre: 'AK', cooldown: 0.1, auto: true, kind: 'bala', range: 18, spread: 0.12, pose: 0.14 },
  bazuca: { nombre: 'Bazuca', cooldown: 1.1, auto: false, kind: 'cohete', range: 24, spread: 0, pose: 0.4 },
};

/** Ancho de la bala: a cuánto de la línea del tiro todavía le pega a alguien. */
export const BULLET_HALF_WIDTH = 0.45;
/** Radio de la explosión de la bazuca, y velocidad del cohete. */
export const BLAST_RADIUS = 3.2;
export const ROCKET_SPEED = 26;
/** Gente que sale corriendo alrededor de cada tiro. */
export const PANIC_RADIUS = 14;

/** El código, sin tildes ni mayúsculas ni espacios de más: "Martín " es "martin". */
export const normalizarCodigo = (texto: string) =>
  texto
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');

/** Códigos que existen y lo que desbloquean. */
export const CODIGOS: Readonly<Record<string, 'modo-martin'>> = { martin: 'modo-martin' };

export const canjeable = (texto: string) => CODIGOS[normalizarCodigo(texto)] ?? null;

export interface Shootable {
  x: number;
  z: number;
}

/**
 * La bala: el primero que corta la línea desde (x, z) hacia (dirX, dirZ), hasta `range`,
 * a menos de BULLET_HALF_WIDTH de la línea. -1 si no le pega a nadie. `along` sale con la
 * distancia hasta el impacto (o `range`).
 */
export function rayTarget(x: number, z: number, dirX: number, dirZ: number, range: number, targets: readonly Shootable[], out = { along: 0 }) {
  const length = Math.hypot(dirX, dirZ) || 1;
  const ux = dirX / length;
  const uz = dirZ / length;
  let best = -1;
  out.along = range;
  targets.forEach((t, i) => {
    const rx = t.x - x;
    const rz = t.z - z;
    const along = rx * ux + rz * uz;
    if (along < 0.2 || along > out.along) return;
    if (Math.abs(rx * uz - rz * ux) > BULLET_HALF_WIDTH) return;
    best = i;
    out.along = along;
  });
  return best;
}

/** Los que quedan dentro del radio de una explosión en (x, z). */
export function blastTargets(x: number, z: number, radius: number, targets: readonly Shootable[]) {
  const hit: number[] = [];
  targets.forEach((t, i) => {
    if (Math.hypot(t.x - x, t.z - z) <= radius) hit.push(i);
  });
  return hit;
}

/** El arma siguiente (para el botón del celular y la tecla Q). */
export const siguienteArma = (arma: Arma): Arma => ARMAS[(ARMAS.indexOf(arma) + 1) % ARMAS.length] ?? 'puno';

/** Gira (dirX, dirZ) un ángulo: el desvío de cada bala. */
export function rotate(dirX: number, dirZ: number, angle: number) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return { x: dirX * c - dirZ * s, z: dirX * s + dirZ * c };
}
