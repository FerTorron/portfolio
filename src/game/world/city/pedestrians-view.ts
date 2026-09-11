import * as THREE from 'three';
import type { IsoCamera } from '@/game/core/camera';
import type { Palette } from '@/game/core/palette';
import {
  FACINGS,
  FRAME_HEIGHT,
  FRAME_WIDTH,
  SHEET_COLUMNS,
  WALK_FRAMES,
  createPlayerSheet,
  type Facing,
} from '@/game/entities/art/player-sheet';
import { CharacterSprite } from '@/game/entities/sprite';
import { SPRITE_DEPTH_BIAS } from '../scene';
import type { Pedestrians } from './pedestrians';

const STRIDE = 0.45;

const pick = <T>(list: readonly T[], seed: number): T => {
  const value = list[seed % list.length];
  if (value === undefined) throw new Error('Lista vacía');
  return value;
};

/** Un sprite por peatón, con la hoja del jugador y colores propios. */
export class PedestriansView {
  readonly objects: THREE.Object3D[] = [];
  private readonly sprites: CharacterSprite[] = [];
  private readonly right = new THREE.Vector3();
  private readonly up = new THREE.Vector3();
  private readonly position = new THREE.Vector3();

  constructor(
    p: Palette,
    private readonly crowd: Pedestrians,
  ) {
    const sheet = createPlayerSheet(p);
    const skins = [p.peach, p.sand, p.orange, p.coral];
    const shirts = [p.sky, p.teal, p.amber, p.violet, p.cream, p.coral, p.orange, p.pink];
    // Sin crema: con la cara de frente se lee como una cabeza pelada.
    const hairs = [p.night, p.line, p.orange, p.amber, p.panel, p.coral];
    for (const person of crowd.people) {
      const sprite = new CharacterSprite({
        sheet,
        columns: SHEET_COLUMNS,
        rows: FACINGS.length,
        frameWidth: FRAME_WIDTH,
        frameHeight: FRAME_HEIGHT,
        palette: p,
        swap: {
          skin: pick(skins, person.look),
          shirt: pick(shirts, Math.floor(person.look / 4)),
          hair: pick(hairs, Math.floor(person.look / 64)),
        },
        depthBias: SPRITE_DEPTH_BIAS,
      });
      sprite.object.name = 'peaton';
      this.sprites.push(sprite);
      this.objects.push(sprite.object);
    }
  }

  update(iso: IsoCamera) {
    iso.groundAxes(this.right, this.up);
    this.crowd.people.forEach((person, i) => {
      const sprite = this.sprites[i];
      if (!sprite) return;
      this.position.set(person.sample.x, 0, person.sample.z);
      iso.snapToPixelGrid(this.position, sprite.object.position);
      const { dirX, dirZ } = person.sample;
      const across = dirX * this.right.x + dirZ * this.right.z;
      const along = dirX * this.up.x + dirZ * this.up.z;
      // Igual que el jugador: en diagonal manda la vista lateral.
      const facing: Facing = Math.abs(across) > 0.2 ? (across > 0 ? 'right' : 'left') : along > 0 ? 'up' : 'down';
      const frame = person.moving ? 1 + (Math.floor(person.walked / STRIDE) % WALK_FRAMES) : 0;
      sprite.setFrame(frame, FACINGS.indexOf(facing));
      sprite.setCameraYaw(iso.yawDeg);
    });
  }

  setSunAzimuth(azimuthDeg: number) {
    for (const sprite of this.sprites) sprite.setSunAzimuth(azimuthDeg);
  }
}
