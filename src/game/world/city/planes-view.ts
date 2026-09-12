import type * as THREE from 'three';
import type { IsoCamera } from '@/game/core/camera';
import type { Palette } from '@/game/core/palette';
import { Billboard } from '@/game/entities/billboard';
import { airplane } from './art';
import { PLANE, Planes } from './planes';

/** El avión que cruza alto: mira hacia donde va en la pantalla y titila sus luces; su sombra cae en el piso. */
export class PlanesView {
  readonly mesh: THREE.Mesh;
  private readonly planes = new Planes();
  private readonly board: Billboard;

  constructor(p: Palette, iso: IsoCamera) {
    this.board = new Billboard({ canvas: airplane(p), frames: 4, iso, x: 0, y: PLANE.altitude, z: 0, lit: true, castShadow: true, name: 'avion' });
    this.mesh = this.board.mesh;
    this.mesh.visible = false;
  }

  /** Devuelve true cuando sale un avión nuevo (para su sonido). */
  update(deltaSeconds: number, timeSeconds: number, playerX: number, playerZ: number, iso: IsoCamera, right: { x: number; z: number }) {
    const started = this.planes.update(deltaSeconds, playerX, playerZ);
    const plane = this.planes.state;
    this.mesh.visible = plane.active;
    if (plane.active) {
      this.board.setPosition(plane.x, PLANE.altitude, plane.z, iso);
      const facingRight = plane.dirX * right.x + plane.dirZ * right.z >= 0;
      this.board.setFrame((facingRight ? 0 : 2) + (Math.floor(timeSeconds * 2) % 2));
    }
    return started;
  }

  setSunAzimuth(azimuthDeg: number) {
    this.board.setSunAzimuth(azimuthDeg);
  }
}
