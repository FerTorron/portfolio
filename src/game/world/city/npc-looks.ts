import type { Palette } from '@/game/core/palette';
import { BUILDS, HAIR_STYLES, type CharacterStyle } from '@/game/entities/art/player-sheet';
import type { SwapColors } from '@/game/entities/palette-swap';
import { seeded } from './layout';

const pick = <T>(list: readonly T[], random: () => number, fallback: T): T => list[Math.floor(random() * list.length)] ?? fallback;

/**
 * Aspecto de un NPC a partir de una semilla: peinado, gorro, contextura, lo que lleva
 * abajo y los cuatro colores. Pocas combinaciones por diseño: las hojas se comparten.
 */
export function npcLook(p: Palette, seed: number): { style: CharacterStyle; swap: SwapColors } {
  const random = seeded(seed * 7919 + 17);
  const hatRoll = random();
  const bottomRoll = random();
  const style: CharacterStyle = {
    hair: pick(HAIR_STYLES, random, 'corto'),
    hat: hatRoll < 0.14 ? 'gorra' : hatRoll < 0.24 ? 'sombrero' : 'ninguno',
    build: pick(BUILDS, random, 'medio'),
    bottom: bottomRoll < 0.55 ? 'pantalon' : bottomRoll < 0.8 ? 'short' : 'pollera',
  };
  const swap: SwapColors = {
    skin: pick([p.peach, p.sand, p.orange, p.coral, p.amber], random, p.peach),
    shirt: pick([p.sky, p.teal, p.amber, p.violet, p.cream, p.coral, p.orange, p.pink], random, p.sky),
    // Sin crema: con la cara de frente se lee como una cabeza pelada.
    hair: pick([p.night, p.line, p.orange, p.amber, p.panel, p.coral], random, p.night),
    pants: pick([p.violet, p.line, p.panel, p.sky, p.sand, p.night, p.teal], random, p.violet),
  };
  return { style, swap };
}
