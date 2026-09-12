import type { PaletteToken } from '@/game/core/palette';
import { canRender } from '@/game/core/pixel-font';
import type { Personaje } from './store';

/*
 * El DNI de Vice Aires: el nombre y el sexo que elige quien entra arman siempre el mismo
 * avatar, número de vecino, barrio y firma. Mayúsculas o espacios de más no cambian nada;
 * otra letra da otra persona. Lógica pura, testeada en vecino.test.ts.
 */

export type Sexo = 'mujer' | 'hombre' | 'sorpresa';
export const SEXOS: readonly Sexo[] = ['mujer', 'hombre', 'sorpresa'];
export const SEXO_LABEL: Record<Sexo, string> = { mujer: 'Mujer', hombre: 'Hombre', sorpresa: 'Sorpresa' };

export interface Vecino {
  nombre: string;
  sexo: Sexo;
  /** Día en que sacó el DNI, AAAA-MM-DD. */
  desde: string;
}

/** Lo que entra en el renglón del nombre del carnet. */
export const NOMBRE_MAX = 18;
const NOMBRE_PERMITIDO = /^[\p{L}\p{N} .'-]+$/u;

/** Sin espacios de más: "  Fer   Torrón " es "Fer Torrón". */
export const limpiarNombre = (nombre: string) => nombre.trim().replace(/\s+/g, ' ');

/** Mismo nombre, misma clave: "Ferchoo" y " ferchoo" arman el mismo avatar. */
export const claveNombre = (nombre: string) => limpiarNombre(nombre).toLocaleLowerCase('es');

/** Letras, números, espacios, puntos, apóstrofos y guiones que la fuente pixel sabe dibujar. */
export function nombreValido(nombre: string) {
  const limpio = limpiarNombre(nombre);
  const mayusculas = limpio.toLocaleUpperCase('es');
  return [...limpio].length >= 2 && [...mayusculas].length <= NOMBRE_MAX && NOMBRE_PERMITIDO.test(limpio) && canRender(mayusculas);
}

/** FNV-1a de 32 bits: el mismo texto da siempre el mismo número. */
export function hashTexto(texto: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Mulberry32: pseudoaleatorio chico y bien repartido a partir de una semilla. */
function aleatorio(semilla: number) {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Pesos<T> = readonly (readonly [T, number])[];

function sortear<T>(random: () => number, opciones: Pesos<T>): T {
  const total = opciones.reduce((suma, [, peso]) => suma + peso, 0);
  let r = random() * total;
  for (const [valor, peso] of opciones) {
    r -= peso;
    if (r < 0) return valor;
  }
  const ultima = opciones[opciones.length - 1];
  if (!ultima) throw new Error('Sorteo sin opciones');
  return ultima[0];
}

interface Plan {
  pelo: Pesos<Personaje['pelo']>;
  gorro: Pesos<Personaje['gorro']>;
  abajo: Pesos<Personaje['abajo']>;
  barba: Pesos<Personaje['barba']>;
  cara: Pesos<Personaje['cara']>;
}

/** Qué tan seguido sale cada cosa según el sexo elegido. Sorpresa mezcla todo. */
const PLANES: Record<Sexo, Plan> = {
  mujer: {
    pelo: [['largo', 40], ['rulos', 25], ['corto', 25], ['rapado', 10]],
    gorro: [['ninguno', 70], ['gorra', 15], ['sombrero', 15]],
    abajo: [['pollera', 35], ['short', 25], ['pantalon', 40]],
    barba: [['ninguna', 1]],
    cara: [['pestanas', 1]],
  },
  hombre: {
    pelo: [['corto', 45], ['rapado', 20], ['rulos', 20], ['largo', 15]],
    gorro: [['ninguno', 65], ['gorra', 25], ['sombrero', 10]],
    abajo: [['pantalon', 65], ['short', 35]],
    barba: [['ninguna', 55], ['barba', 25], ['bigote', 20]],
    cara: [['simple', 1]],
  },
  sorpresa: {
    pelo: [['corto', 1], ['largo', 1], ['rulos', 1], ['rapado', 1]],
    gorro: [['ninguno', 2], ['gorra', 1], ['sombrero', 1]],
    abajo: [['pantalon', 1], ['short', 1], ['pollera', 1]],
    barba: [['ninguna', 3], ['barba', 1], ['bigote', 1]],
    cara: [['simple', 1], ['pestanas', 1]],
  },
};

const PIELES: Pesos<PaletteToken> = [['cream', 1], ['sand', 1], ['peach', 1], ['amber', 1], ['orange', 1], ['coral', 1]];
// Los colores de pelo naturales salen más seguido que los de fantasía.
const PELOS: Pesos<PaletteToken> = [['night', 3], ['line', 3], ['orange', 2], ['amber', 1.5], ['violet', 1], ['pink', 1], ['teal', 1]];
const REMERAS: readonly PaletteToken[] = ['pink', 'coral', 'orange', 'amber', 'teal', 'sky', 'violet', 'night', 'cream'];
const PANTALONES: readonly PaletteToken[] = ['violet', 'line', 'panel', 'night', 'sky', 'teal', 'sand', 'coral'];
const ANTEOJOS: Pesos<Personaje['anteojos']> = [['ninguno', 70], ['lentes', 18], ['sol', 12]];
const CUERPOS: Pesos<Personaje['cuerpo']> = [['medio', 1], ['robusto', 1]];

const parejo = <T>(lista: readonly T[]): Pesos<T> => lista.map((valor) => [valor, 1] as const);

/** El personaje de ese nombre: siempre el mismo, con miles de combinaciones posibles. */
export function avatarDe(nombre: string, sexo: Sexo): Personaje {
  const random = aleatorio(hashTexto(`${claveNombre(nombre)}|${sexo}`));
  const plan = PLANES[sexo];
  const shirt = sortear(random, parejo(REMERAS));
  // Remera y pantalón del mismo color se leen como un mameluco: se corre al siguiente.
  const pantsSorteado = sortear(random, parejo(PANTALONES));
  const pants = pantsSorteado === shirt ? (PANTALONES[(PANTALONES.indexOf(pantsSorteado) + 1) % PANTALONES.length] ?? pantsSorteado) : pantsSorteado;
  return {
    skin: sortear(random, PIELES),
    hair: sortear(random, PELOS),
    shirt,
    pants,
    pelo: sortear(random, plan.pelo),
    gorro: sortear(random, plan.gorro),
    cuerpo: sortear(random, CUERPOS),
    abajo: sortear(random, plan.abajo),
    anteojos: sortear(random, ANTEOJOS),
    barba: sortear(random, plan.barba),
    cara: sortear(random, plan.cara),
  };
}

const conPuntos = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

/** Número de vecino de ocho cifras, como un DNI: "12.345.678". */
export function numeroDeVecino(nombre: string, sexo: Sexo) {
  return conPuntos(10_000_000 + (hashTexto(`dni|${claveNombre(nombre)}|${sexo}`) % 90_000_000));
}

/** Barrios de Vice Aires; ninguno pasa de nueve letras (lo que entra en el carnet). */
export const BARRIOS = ['OBELISCO', 'COSTANERA', 'LA RAMBLA', 'BULEVAR', 'LA PLAYA', 'EL CRUCE', 'LA PLAZA'] as const;

export function barrioDe(nombre: string, sexo: Sexo) {
  return BARRIOS[hashTexto(`barrio|${claveNombre(nombre)}|${sexo}`) % BARRIOS.length] ?? BARRIOS[0];
}

/** "2026-09-12" como en el carnet: "12.09.2026". */
export function fechaDni(desde: string) {
  const [anio = '', mes = '', dia = ''] = desde.split('-');
  return `${dia}.${mes}.${anio}`;
}

/** El día de hoy en la hora local, AAAA-MM-DD. */
export function hoyIso(fecha: Date) {
  const dos = (n: number) => String(n).padStart(2, '0');
  return `${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}-${dos(fecha.getDate())}`;
}

/** Área de la firma en el carnet, en píxeles. */
export const FIRMA = { width: 64, height: 11 } as const;

/** Trazo de la firma: puntos que se unen con líneas, siempre los mismos para ese nombre. */
export function firmaDe(nombre: string): (readonly [number, number])[] {
  const random = aleatorio(hashTexto(`firma|${claveNombre(nombre)}`));
  const puntos: (readonly [number, number])[] = [];
  let x = 0;
  let y = Math.floor(FIRMA.height / 2);
  puntos.push([x, y]);
  while (x < FIRMA.width - 6) {
    x = Math.min(FIRMA.width - 1, x + 2 + Math.floor(random() * 4));
    y = Math.max(0, Math.min(FIRMA.height - 1, y + Math.floor(random() * 9) - 4));
    puntos.push([x, y]);
  }
  return puntos;
}

/** Caracteres por renglón de la línea de lectura mecánica del carnet. */
export const MRZ_LARGO = 28;

/** La línea de abajo del carnet, al estilo de los documentos: "IDVAR<12345678<<FERCHOO<<<". */
export function lineaMrz(vecino: Vecino) {
  const numero = numeroDeVecino(vecino.nombre, vecino.sexo).replaceAll('.', '');
  const nombre = limpiarNombre(vecino.nombre)
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '<');
  return `IDVAR<${numero}<<${nombre}`.padEnd(MRZ_LARGO, '<').slice(0, MRZ_LARGO);
}

/** Nombre del archivo del carnet descargado. */
export function archivoDni(vecino: Vecino) {
  const slug = claveNombre(vecino.nombre)
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `dni-vice-aires-${slug || 'vecino'}.png`;
}

/** Lo guardado en localStorage, validado: si algo no cierra, no hay DNI. */
export function parseVecino(value: unknown): Vecino | null {
  if (typeof value !== 'object' || value === null) return null;
  const { nombre, sexo, desde } = value as Record<string, unknown>;
  if (typeof nombre !== 'string' || !nombreValido(nombre)) return null;
  const sexoValido = SEXOS.find((s) => s === sexo);
  if (!sexoValido || typeof desde !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(desde)) return null;
  return { nombre: limpiarNombre(nombre), sexo: sexoValido, desde };
}
