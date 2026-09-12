import * as THREE from 'three';
import type { Palette } from '@/game/core/palette';

/*
 * Personajes editables: los sprites se dibujan con colores índice puros y un
 * shader los reemplaza por los colores elegidos. Cada zona tiene un tono base y
 * uno de sombra. Ningún token de la paleta tiene canales en 0, así que no hay
 * falsos positivos.
 */
export const SWAP_INDEX = {
  skin: { base: '#ff00ff', shade: '#800080' },
  shirt: { base: '#00ff00', shade: '#008000' },
  hair: { base: '#0000ff', shade: '#000080' },
  pants: { base: '#00ffff', shade: '#008080' },
} as const;

export type SwapSlot = keyof typeof SWAP_INDEX;
export type SwapColors = Record<SwapSlot, string>;

export function defaultSwapColors(p: Palette): SwapColors {
  return { skin: p.peach, shirt: p.pink, hair: p.line, pants: p.violet };
}

/** Tono de sombra de una zona: el color base mezclado con --line. */
export function shadeOf(base: string, p: Palette) {
  return new THREE.Color(base).lerp(new THREE.Color(p.line), 0.4);
}

export const PALETTE_SWAP_GLSL = /* glsl */ `
uniform vec3 uSwapSkin;
uniform vec3 uSwapSkinShade;
uniform vec3 uSwapShirt;
uniform vec3 uSwapShirtShade;
uniform vec3 uSwapHair;
uniform vec3 uSwapHairShade;
uniform vec3 uSwapPants;
uniform vec3 uSwapPantsShade;

// Colores índice en espacio lineal: 0xFF = 1.0 y 0x80 ≈ 0.216. Solo esos dos niveles
// exactos cuentan: --teal (#16c2c2) tiene rojo casi nulo y verde igual a azul, y con un
// umbral amplio se confundía con el índice del pantalón. Espejo en swapSlotForLinear.
float indexLevel( float v ) {
  return v > 0.9 ? 2.0 : ( abs( v - 0.216 ) < 0.02 ? 1.0 : 0.0 );
}

vec3 paletteSwap( vec3 c ) {
  const float off = 0.01;
  if ( c.g < off && abs( c.r - c.b ) < off && indexLevel( c.r ) > 0.5 ) return indexLevel( c.r ) > 1.5 ? uSwapSkin : uSwapSkinShade;
  if ( c.r < off && c.b < off && indexLevel( c.g ) > 0.5 ) return indexLevel( c.g ) > 1.5 ? uSwapShirt : uSwapShirtShade;
  if ( c.r < off && c.g < off && indexLevel( c.b ) > 0.5 ) return indexLevel( c.b ) > 1.5 ? uSwapHair : uSwapHairShade;
  if ( c.r < off && abs( c.g - c.b ) < off && indexLevel( c.g ) > 0.5 ) return indexLevel( c.g ) > 1.5 ? uSwapPants : uSwapPantsShade;
  return c;
}
`;

const indexLevel = (v: number) => (v > 0.9 ? 2 : Math.abs(v - 0.216) < 0.02 ? 1 : 0);

/** La misma decisión que el shader, en TypeScript, para testearla contra la paleta. */
export function swapSlotForLinear(r: number, g: number, b: number): { slot: SwapSlot; shade: boolean } | null {
  const off = 0.01;
  if (g < off && Math.abs(r - b) < off && indexLevel(r) > 0) return { slot: 'skin', shade: indexLevel(r) === 1 };
  if (r < off && b < off && indexLevel(g) > 0) return { slot: 'shirt', shade: indexLevel(g) === 1 };
  if (r < off && g < off && indexLevel(b) > 0) return { slot: 'hair', shade: indexLevel(b) === 1 };
  if (r < off && Math.abs(g - b) < off && indexLevel(g) > 0) return { slot: 'pants', shade: indexLevel(g) === 1 };
  return null;
}
