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

// Colores índice en espacio lineal: 0xFF = 1.0 y 0x80 ≈ 0.216.
vec3 paletteSwap( vec3 c ) {
  const float off = 0.01;
  if ( c.g < off && c.r > 0.1 && abs( c.r - c.b ) < off ) return c.r > 0.6 ? uSwapSkin : uSwapSkinShade;
  if ( c.r < off && c.b < off && c.g > 0.1 ) return c.g > 0.6 ? uSwapShirt : uSwapShirtShade;
  if ( c.r < off && c.g < off && c.b > 0.1 ) return c.b > 0.6 ? uSwapHair : uSwapHairShade;
  if ( c.r < off && c.g > 0.1 && abs( c.g - c.b ) < off ) return c.g > 0.6 ? uSwapPants : uSwapPantsShade;
  return c;
}
`;
