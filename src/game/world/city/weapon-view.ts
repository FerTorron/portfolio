import * as THREE from 'three';
import { CAMERA_PITCH, PPU, type IsoCamera } from '@/game/core/camera';
import type { Palette } from '@/game/core/palette';
import { Billboard } from '@/game/entities/billboard';
import * as art from './art';
import type { Arma } from './weapons';

const DEG = Math.PI / 180;
/** Altura de la mano con el brazo estirado (fila 23 de 48 del sprite, desde los pies). */
const HAND_Y = 23 / (PPU * Math.cos(CAMERA_PITCH * DEG)) - art.WEAPON_FRAME.height / 2 / (PPU * Math.cos(CAMERA_PITCH * DEG));
/** Corrimiento del centro del arma hacia el lado al que mira, en unidades de pantalla. */
const HAND_SIDE = 17 / PPU;
/** Cuánto se adelanta hacia la cámara: el arma va delante del personaje. */
const TOWARD_CAMERA = 0.6;
/** Altura de las balas y del cohete. */
export const SHOT_Y = 1.5;
const TRACER_SECONDS = 0.06;
const FLASH_SECONDS = 0.06;
const EXPLOSION_SECONDS = 0.5;
const POOF_SECONDS = 0.45;
const TRACERS = 6;
const EXPLOSIONS = 3;
const POOFS = 6;
const ROCKETS = 3;

const WEAPON_FRAME: Record<Exclude<Arma, 'puno'>, number> = { pistola: 0, ak: 2, bazuca: 4 };

interface Timed {
  board: Billboard;
  left: number;
  frames: number;
  seconds: number;
}

/**
 * Lo que se ve del modo Martín: el arma en la mano mientras tira, las balas (una línea de
 * un píxel), el fogonazo, los cohetes, las explosiones y las nubes de humo.
 */
export class WeaponView {
  readonly objects: THREE.Object3D[] = [];
  private readonly hand: Billboard;
  private readonly flash: Timed;
  private readonly explosions: Timed[] = [];
  private readonly poofs: Timed[] = [];
  private readonly rockets: Billboard[] = [];
  private readonly tracers: { line: THREE.Line; left: number }[] = [];
  private nextExplosion = 0;
  private nextPoof = 0;
  private nextTracer = 0;
  private readonly forward = new THREE.Vector3();
  private readonly right = new THREE.Vector3();
  private readonly up = new THREE.Vector3();

  constructor(p: Palette, iso: IsoCamera) {
    this.hand = this.board(art.weaponSheet(p), 6, iso, 'arma', false);
    this.flash = { board: this.board(art.punchSpark(p), 2, iso, 'fogonazo', false), left: 0, frames: 2, seconds: FLASH_SECONDS };
    const boom = art.explosion(p);
    for (let i = 0; i < EXPLOSIONS; i++) this.explosions.push({ board: this.board(boom, 4, iso, 'explosion', true), left: 0, frames: 4, seconds: EXPLOSION_SECONDS });
    const smoke = art.poof(p);
    for (let i = 0; i < POOFS; i++) this.poofs.push({ board: this.board(smoke, 3, iso, 'humo', true), left: 0, frames: 3, seconds: POOF_SECONDS });
    const rocket = art.rocket(p);
    for (let i = 0; i < ROCKETS; i++) this.rockets.push(this.board(rocket, 2, iso, 'cohete', true));
    const material = new THREE.LineBasicMaterial({ color: new THREE.Color(p.amber) });
    for (let i = 0; i < TRACERS; i++) {
      const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
      const line = new THREE.Line(geometry, material);
      line.name = 'bala';
      line.visible = false;
      line.frustumCulled = false;
      this.tracers.push({ line, left: 0 });
      this.objects.push(line);
    }
  }

  private board(canvas: HTMLCanvasElement, frames: number, iso: IsoCamera, name: string, depth: boolean) {
    const board = new Billboard({ canvas, frames, iso, x: 0, y: 0, z: 0, lit: false, castShadow: false, name });
    board.mesh.visible = false;
    if (!depth) {
      // Lo que va pegado al jugador se dibuja encima de él.
      const material = board.mesh.material;
      if (material instanceof THREE.Material) material.depthTest = false;
      board.mesh.renderOrder = 9;
    }
    this.objects.push(board.mesh);
    return board;
  }

  /** El arma en la mano del jugador en (x, z) mirando a `facing`, o nada (puño, de frente o de espaldas). */
  setHand(arma: Arma | null, facing: 'left' | 'right' | 'up' | 'down', x: number, z: number, iso: IsoCamera) {
    const side = facing === 'left' ? -1 : facing === 'right' ? 1 : 0;
    if (!arma || arma === 'puno' || side === 0) {
      this.hand.mesh.visible = false;
      return;
    }
    iso.groundAxes(this.right, this.up);
    iso.camera.getWorldDirection(this.forward);
    this.hand.setFrame(WEAPON_FRAME[arma] + (side > 0 ? 1 : 0));
    this.hand.setPosition(
      x + this.right.x * side * HAND_SIDE - this.forward.x * TOWARD_CAMERA,
      HAND_Y - this.forward.y * TOWARD_CAMERA,
      z + this.right.z * side * HAND_SIDE - this.forward.z * TOWARD_CAMERA,
      iso,
    );
    this.hand.mesh.visible = true;
  }

  /** Una bala de (x0, z0) a (x1, z1), con el fogonazo en la boca. */
  shot(x0: number, z0: number, x1: number, z1: number, iso: IsoCamera) {
    const tracer = this.tracers[this.nextTracer++ % this.tracers.length];
    if (tracer) {
      const position = tracer.line.geometry.getAttribute('position');
      position.setXYZ(0, x0, SHOT_Y, z0);
      position.setXYZ(1, x1, SHOT_Y, z1);
      position.needsUpdate = true;
      tracer.line.visible = true;
      tracer.left = TRACER_SECONDS;
    }
    this.start(this.flash, x0, SHOT_Y - 0.5, z0, iso);
  }

  /** El fogonazo solo (la bazuca). */
  muzzle(x: number, z: number, iso: IsoCamera) {
    this.start(this.flash, x, SHOT_Y - 0.5, z, iso);
  }

  explode(x: number, z: number, iso: IsoCamera) {
    const slot = this.explosions[this.nextExplosion++ % this.explosions.length];
    if (slot) this.start(slot, x, 0, z, iso);
  }

  poof(x: number, z: number, iso: IsoCamera) {
    const slot = this.poofs[this.nextPoof++ % this.poofs.length];
    if (slot) this.start(slot, x, 0.3, z, iso);
  }

  /** Los cohetes en vuelo: posición y hacia qué lado de la pantalla van. */
  setRockets(rockets: readonly { x: number; z: number; dirX: number; dirZ: number }[], iso: IsoCamera) {
    iso.groundAxes(this.right, this.up);
    this.rockets.forEach((board, i) => {
      const rocket = rockets[i];
      board.mesh.visible = rocket !== undefined;
      if (!rocket) return;
      board.setFrame(rocket.dirX * this.right.x + rocket.dirZ * this.right.z > 0 ? 1 : 0);
      board.setPosition(rocket.x, SHOT_Y - 0.2, rocket.z, iso);
    });
  }

  private start(slot: Timed, x: number, y: number, z: number, iso: IsoCamera) {
    slot.left = slot.seconds;
    slot.board.setFrame(0);
    slot.board.setPosition(x, y, z, iso);
    slot.board.mesh.visible = true;
  }

  update(deltaSeconds: number, iso: IsoCamera) {
    for (const tracer of this.tracers) {
      if (tracer.left <= 0) continue;
      tracer.left -= deltaSeconds;
      tracer.line.visible = tracer.left > 0;
    }
    for (const slot of [this.flash, ...this.explosions, ...this.poofs]) {
      if (slot.left <= 0) continue;
      slot.left -= deltaSeconds;
      slot.board.mesh.visible = slot.left > 0;
      slot.board.setFrame(Math.min(slot.frames - 1, Math.floor((1 - slot.left / slot.seconds) * slot.frames)));
      slot.board.setView(iso);
    }
  }
}
