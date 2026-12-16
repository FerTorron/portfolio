import * as THREE from 'three';
import type { IsoCamera } from '@/game/core/camera';
import type { Palette } from '@/game/core/palette';
import { Billboard } from '@/game/entities/billboard';
import * as art from './art';
import { REACTION_PAGES } from './punch';

/** Cuánto se ve la queja y la estrella del golpe. */
const BUBBLE_SECONDS = 2;
const SPARK_SECONDS = 0.18;
/** Globos a la vez: alcanza para varias piñas seguidas. */
const BUBBLES = 3;
/** Altura del globo: arriba de la cabeza del que quedó sentado. */
const BUBBLE_Y = 2.9;
const SPARK_Y = 1.9;

interface Slot {
  board: Billboard;
  left: number;
}

/** Lo que se ve de una piña: la estrella del golpe y el globo con la queja del que la recibió. */
export class PunchView {
  readonly objects: THREE.Object3D[] = [];
  private readonly bubbles: Slot[] = [];
  private readonly spark: Slot;
  private next = 0;

  constructor(p: Palette, iso: IsoCamera) {
    const bubbleCanvas = art.speechBubble(p, REACTION_PAGES);
    for (let i = 0; i < BUBBLES; i++) {
      this.bubbles.push({ board: this.board(bubbleCanvas, REACTION_PAGES.length, iso, 'globo-pina'), left: 0 });
    }
    this.spark = { board: this.board(art.punchSpark(p), 2, iso, 'pina'), left: 0 };
  }

  private board(canvas: HTMLCanvasElement, frames: number, iso: IsoCamera, name: string) {
    const board = new Billboard({ canvas, frames, iso, x: 0, y: 0, z: 0, lit: false, castShadow: false, name });
    board.mesh.visible = false;
    // Como el globo de Tito: se lee siempre, no lo tapa nada.
    const material = board.mesh.material;
    if (material instanceof THREE.Material) material.depthTest = false;
    board.mesh.renderOrder = 10;
    this.objects.push(board.mesh);
    return board;
  }

  /** Piña a (x, z) desde (fromX, fromZ): la estrella entre los dos y el globo con la página `page`. */
  show(x: number, z: number, page: number, fromX: number, fromZ: number, iso: IsoCamera) {
    const bubble = this.bubbles[this.next++ % this.bubbles.length];
    if (bubble) {
      bubble.board.setFrame(page);
      bubble.board.setPosition(x, BUBBLE_Y, z, iso);
      bubble.board.mesh.visible = true;
      bubble.left = BUBBLE_SECONDS;
    }
    this.spark.board.setFrame(0);
    this.spark.board.setPosition((x + fromX) / 2, SPARK_Y, (z + fromZ) / 2, iso);
    this.spark.board.mesh.visible = true;
    this.spark.left = SPARK_SECONDS;
  }

  update(deltaSeconds: number, iso: IsoCamera) {
    for (const slot of [...this.bubbles, this.spark]) {
      if (slot.left <= 0) continue;
      slot.left -= deltaSeconds;
      slot.board.mesh.visible = slot.left > 0;
      // Al girar la cámara el globo sigue mirándola.
      slot.board.setView(iso);
    }
    if (this.spark.left > 0) this.spark.board.setFrame(this.spark.left < SPARK_SECONDS / 2 ? 1 : 0);
  }
}
