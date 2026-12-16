import * as THREE from 'three';
import type { IsoCamera } from '@/game/core/camera';
import type { Axis } from '@/game/core/input';
import { moveAndSlide, type CollisionGrid, type Footprint, type Rect } from '@/game/world/collision';
import { FACINGS, PUNCH_COLUMN, WALK_FRAMES, type Facing } from './art/player-sheet';
import type { CharacterSprite } from './sprite';

/** Caja de los pies. Cuadrada porque con la cámara a 45° se camina en diagonal respecto de la grilla. */
export const PLAYER_FOOTPRINT: Footprint = { halfX: 0.4, halfZ: 0.4 };
/** Corriendo (Shift o el joystick hasta el borde) va casi al doble. */
export const RUN_MULTIPLIER = 1.8;
/** Lo que dura la piña: mientras tanto el jugador no camina. */
export const PUNCH_SECONDS = 0.3;

export class Player {
  /** Posición lógica continua sobre el piso. El sprite se dibuja redondeado. */
  readonly position = new THREE.Vector3();
  facing: Facing = 'down';
  /** Unidades de mundo por segundo. */
  speed = 5;
  /** Distancia recorrida por cada frame de la caminata. */
  stride = 0.45;
  /** 0 = quieto; 1..WALK_FRAMES = caminata; PUNCH_COLUMN = piña. */
  frame = 0;
  /** Segundos que le quedan a la piña en curso. */
  private punching = 0;

  private walkDistance = 0;
  private readonly screenRight = new THREE.Vector3();
  private readonly screenUp = new THREE.Vector3();

  constructor(readonly sprite: CharacterSprite) {}

  /** `axis` está en coordenadas de pantalla: arriba en el teclado es arriba en la pantalla. */
  update(deltaSeconds: number, axis: Axis, iso: IsoCamera, grid: CollisionGrid, obstacles: readonly Rect[] = []) {
    if (this.punching > 0) {
      this.punching = Math.max(0, this.punching - deltaSeconds);
      this.walkDistance = 0;
      this.frame = this.punching > 0 ? PUNCH_COLUMN : 0;
      this.syncSprite(iso);
      return;
    }
    let moved = 0;
    if (axis.x !== 0 || axis.y !== 0) {
      // En diagonal manda la vista lateral.
      if (axis.x !== 0) this.facing = axis.x > 0 ? 'right' : 'left';
      else this.facing = axis.y > 0 ? 'up' : 'down';

      iso.groundAxes(this.screenRight, this.screenUp);
      const step = (this.speed * (axis.run ? RUN_MULTIPLIER : 1) * deltaSeconds) / Math.hypot(axis.x, axis.y);
      const dx = (this.screenRight.x * axis.x + this.screenUp.x * axis.y) * step;
      const dz = (this.screenRight.z * axis.x + this.screenUp.z * axis.y) * step;
      const result = moveAndSlide(grid, this.position.x, this.position.z, dx, dz, PLAYER_FOOTPRINT, obstacles);
      moved = Math.hypot(result.x - this.position.x, result.z - this.position.z);
      this.position.x = result.x;
      this.position.z = result.z;
    }

    // La animación avanza por distancia recorrida, no por tiempo: no patina.
    if (moved > 1e-6) {
      this.walkDistance += moved;
      this.frame = 1 + (Math.floor(this.walkDistance / this.stride) % WALK_FRAMES);
    } else {
      this.walkDistance = 0;
      this.frame = 0;
    }
    this.syncSprite(iso);
  }

  /** Tira una piña hacia donde mira. false si ya hay una en curso. */
  punch(iso: IsoCamera) {
    if (this.punching > 0) return false;
    this.punching = PUNCH_SECONDS;
    this.frame = PUNCH_COLUMN;
    this.syncSprite(iso);
    return true;
  }

  /** Hacia dónde mira, en el piso del mundo (unitario). */
  facingDirection(iso: IsoCamera, out: THREE.Vector3) {
    iso.groundAxes(this.screenRight, this.screenUp);
    const axis = this.facing === 'right' || this.facing === 'left' ? this.screenRight : this.screenUp;
    const sign = this.facing === 'left' || this.facing === 'down' ? -1 : 1;
    return out.set(axis.x * sign, 0, axis.z * sign).normalize();
  }

  teleport(x: number, z: number, iso: IsoCamera) {
    this.position.set(x, 0, z);
    this.walkDistance = 0;
    this.frame = 0;
    this.punching = 0;
    this.syncSprite(iso);
  }

  syncSprite(iso: IsoCamera) {
    // Regla 1: el sprite se dibuja sobre la grilla de píxeles, igual que la cámara.
    iso.snapToPixelGrid(this.position, this.sprite.object.position);
    this.sprite.setFrame(this.frame, FACINGS.indexOf(this.facing));
    this.sprite.setCameraYaw(iso.yawDeg);
  }
}
