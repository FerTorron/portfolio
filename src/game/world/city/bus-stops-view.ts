import * as THREE from 'three';
import type { IsoCamera } from '@/game/core/camera';
import type { Palette } from '@/game/core/palette';
import { FACINGS, FRAME_HEIGHT, FRAME_WIDTH, SHEET_COLUMNS, createPlayerSheet, type Facing } from '@/game/entities/art/player-sheet';
import { CharacterSprite } from '@/game/entities/sprite';
import { SPRITE_DEPTH_BIAS } from '../scene';
import { STOP_CAPACITY, type BusStopQueues } from './bus-stops';
import { seeded, type CityProps } from './layout';

/** Dónde para cada uno a lo largo del refugio: los dos primeros de pie, el tercero frente al banco. */
const SLOT_DZ = [-2, -0.7, 1.4] as const;

/** La gente de las paradas: sprites quietos mirando a la calle, visibles según la cola. */
export class BusStopsView {
  readonly objects: THREE.Object3D[] = [];
  private readonly people: { sprite: CharacterSprite; base: THREE.Vector3; stop: number; slot: number; toRoadX: number }[] = [];
  private readonly right = new THREE.Vector3();
  private readonly up = new THREE.Vector3();

  constructor(
    p: Palette,
    stops: CityProps['busStops'],
    private readonly queues: BusStopQueues,
    iso: IsoCamera,
  ) {
    const sheet = createPlayerSheet(p);
    const random = seeded(31);
    const pick = (list: readonly string[]) => list[Math.floor(random() * list.length)] ?? p.cream;
    const skins = [p.peach, p.sand, p.orange, p.coral];
    const shirts = [p.sky, p.teal, p.amber, p.violet, p.cream, p.coral, p.orange, p.pink];
    const hairs = [p.night, p.line, p.orange, p.amber, p.panel, p.coral];
    stops.forEach((stop, s) => {
      const toRoadX = stop.side === 'west' ? 1 : -1;
      for (let slot = 0; slot < STOP_CAPACITY; slot++) {
        const sprite = new CharacterSprite({
          sheet,
          columns: SHEET_COLUMNS,
          rows: FACINGS.length,
          frameWidth: FRAME_WIDTH,
          frameHeight: FRAME_HEIGHT,
          palette: p,
          swap: { skin: pick(skins), shirt: pick(shirts), hair: pick(hairs) },
          depthBias: SPRITE_DEPTH_BIAS,
        });
        sprite.object.name = 'esperando-colectivo';
        const base = new THREE.Vector3(stop.x + toRoadX * 0.25, 0, stop.z + (SLOT_DZ[slot] ?? 0));
        this.people.push({ sprite, base, stop: s, slot, toRoadX });
        this.objects.push(sprite.object);
      }
    });
    this.setView(iso);
    this.update();
  }

  update() {
    for (const person of this.people) person.sprite.object.visible = person.slot < (this.queues.waiting[person.stop] ?? 0);
  }

  /** Posición ajustada a la grilla y cara hacia la calle después de cada giro. */
  setView(iso: IsoCamera) {
    iso.groundAxes(this.right, this.up);
    for (const person of this.people) {
      iso.snapToPixelGrid(person.base, person.sprite.object.position);
      const across = person.toRoadX * this.right.x;
      const along = person.toRoadX * this.up.x;
      const facing: Facing = Math.abs(across) > 0.2 ? (across > 0 ? 'right' : 'left') : along > 0 ? 'up' : 'down';
      person.sprite.setFrame(0, FACINGS.indexOf(facing));
      person.sprite.setCameraYaw(iso.yawDeg);
    }
  }

  setSunAzimuth(azimuthDeg: number) {
    for (const person of this.people) person.sprite.setSunAzimuth(azimuthDeg);
  }
}
