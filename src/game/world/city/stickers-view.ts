import type * as THREE from 'three';
import type { IsoCamera } from '@/game/core/camera';
import type { Palette } from '@/game/core/palette';
import { Billboard } from '@/game/entities/billboard';
import * as art from './art';
import { STICKERS } from './stickers';

/** Altura de la figurita sobre el piso y cuánto sube al flotar. */
const HOVER = 0.45;
const BOB = 0.15;

/** Las figuritas que faltan juntar: flotan de a saltos de píxel y brillan, con su sombra. */
export class StickersView {
  readonly objects: THREE.Object3D[] = [];
  private readonly boards = new Map<string, Billboard>();

  constructor(p: Palette, iso: IsoCamera) {
    for (const sticker of STICKERS) {
      const board = new Billboard({ canvas: art.stickerCard(p, sticker), frames: 2, iso, x: sticker.x, y: HOVER, z: sticker.z, lit: false, castShadow: true, name: 'figurita' });
      this.boards.set(sticker.id, board);
      this.objects.push(board.mesh);
    }
  }

  setCollected(collected: ReadonlySet<string>) {
    for (const [id, board] of this.boards) board.mesh.visible = !collected.has(id);
  }

  update(timeSeconds: number, iso: IsoCamera) {
    STICKERS.forEach((sticker, i) => {
      const board = this.boards.get(sticker.id);
      if (!board?.mesh.visible) return;
      const up = Math.floor(timeSeconds * 1.6 + i * 0.37) % 2 === 0 ? 0 : BOB;
      board.setPosition(sticker.x, HOVER + up, sticker.z, iso);
      board.setFrame(Math.floor(timeSeconds * 3 + i) % 2);
    });
  }

  setSunAzimuth(azimuthDeg: number) {
    for (const board of this.boards.values()) board.setSunAzimuth(azimuthDeg);
  }
}
