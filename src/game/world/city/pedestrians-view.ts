import * as THREE from 'three';
import type { IsoCamera } from '@/game/core/camera';
import type { Palette } from '@/game/core/palette';
import {
  FACINGS,
  FRAME_HEIGHT,
  FRAME_WIDTH,
  HURT_COLUMN,
  SHEET_COLUMNS,
  WALK_FRAMES,
  cachedCharacterSheet,
  type Facing,
} from '@/game/entities/art/player-sheet';
import { CharacterSprite } from '@/game/entities/sprite';
import { SPRITE_DEPTH_BIAS } from '../scene';
import { DOG_FRAME, dogSheet } from './animals';
import { skateboard, umbrella } from './art';
import { npcLook } from './npc-looks';
import { emptySample } from './paths';
import type { Pedestrian, Pedestrians } from './pedestrians';

const STRIDE = 0.45;
const DOG_STRIDE = 0.3;
/** Dónde va cada perro: unidades detrás del dueño y hacia su derecha. */
const DOG_SLOTS = [
  { back: 1, side: 0.65 },
  { back: 1.7, side: -0.55 },
] as const;

/** Un sprite por peatón, cada uno con su peinado, gorro, ropa y colores, y los perros de quien los pasea. */
export class PedestriansView {
  readonly objects: THREE.Object3D[] = [];
  private readonly sprites: CharacterSprite[] = [];
  private readonly dogs: { sprite: CharacterSprite; owner: Pedestrian; back: number; side: number }[] = [];
  private readonly boards = new Map<Pedestrian, CharacterSprite>();
  private readonly umbrellas = new Map<Pedestrian, CharacterSprite>();
  private raining = false;
  private readonly right = new THREE.Vector3();
  private readonly up = new THREE.Vector3();
  private readonly position = new THREE.Vector3();
  private readonly sample = emptySample();

  constructor(
    p: Palette,
    private readonly crowd: Pedestrians,
  ) {
    const coats = [dogSheet(p, p.amber, p.cream), dogSheet(p, p.cream, p.coral), dogSheet(p, p.sand, p.orange)];
    const boardCanvas = skateboard(p);
    const umbrellas = [umbrella(p, p.pink, p.cream), umbrella(p, p.teal, p.sky), umbrella(p, p.amber, p.coral), umbrella(p, p.night, p.violet)];
    let dogCount = 0;
    for (const person of crowd.people) {
      const { style, swap } = npcLook(p, person.look);
      const sprite = new CharacterSprite({
        sheet: cachedCharacterSheet(p, style),
        columns: SHEET_COLUMNS,
        rows: FACINGS.length,
        frameWidth: FRAME_WIDTH,
        frameHeight: FRAME_HEIGHT,
        palette: p,
        swap,
        depthBias: SPRITE_DEPTH_BIAS,
      });
      sprite.object.name = 'peaton';
      this.sprites.push(sprite);
      this.objects.push(sprite.object);
      // Dos de cada tres llevan paraguas cuando llueve.
      if (!person.skater && person.look % 3 !== 0) {
        const sheet = umbrellas[person.look % umbrellas.length] ?? boardCanvas;
        const shade = new CharacterSprite({
          sheet,
          columns: 1,
          rows: 1,
          frameWidth: sheet.width,
          frameHeight: sheet.height,
          palette: p,
          swap,
          depthBias: SPRITE_DEPTH_BIAS + 0.05,
        });
        shade.object.name = 'paraguas';
        shade.object.visible = false;
        this.umbrellas.set(person, shade);
        this.objects.push(shade.object);
      }
      if (person.skater) {
        const board = new CharacterSprite({
          sheet: boardCanvas,
          columns: 1,
          rows: 1,
          frameWidth: boardCanvas.width,
          frameHeight: boardCanvas.height,
          palette: p,
          swap,
          depthBias: SPRITE_DEPTH_BIAS + 0.05,
        });
        board.object.name = 'skate';
        this.boards.set(person, board);
        this.objects.push(board.object);
      }

      for (let d = 0; d < Math.min(person.dogs, DOG_SLOTS.length); d++) {
        const slot = DOG_SLOTS[d];
        const sheet = coats[dogCount++ % coats.length];
        if (!slot || !sheet) continue;
        const dog = new CharacterSprite({
          sheet,
          columns: DOG_FRAME.columns,
          rows: FACINGS.length,
          frameWidth: DOG_FRAME.width,
          frameHeight: DOG_FRAME.height,
          palette: p,
          swap,
          depthBias: SPRITE_DEPTH_BIAS,
        });
        dog.object.name = 'perro';
        this.dogs.push({ sprite: dog, owner: person, back: slot.back, side: slot.side });
        this.objects.push(dog.object);
      }
    }
  }

  private facingFor(dirX: number, dirZ: number): Facing {
    const across = dirX * this.right.x + dirZ * this.right.z;
    const along = dirX * this.up.x + dirZ * this.up.z;
    // Igual que el jugador: en diagonal manda la vista lateral.
    return Math.abs(across) > 0.2 ? (across > 0 ? 'right' : 'left') : along > 0 ? 'up' : 'down';
  }

  update(iso: IsoCamera) {
    iso.groundAxes(this.right, this.up);
    this.crowd.people.forEach((person, i) => {
      const sprite = this.sprites[i];
      if (!sprite) return;
      const board = this.boards.get(person);
      const shade = this.umbrellas.get(person);
      // Quien no está en la calle a esta hora no se ve, con su tabla y su paraguas.
      sprite.object.visible = person.active;
      if (board) board.object.visible = person.active;
      // Sentado en el piso después de una piña, el paraguas se le cae.
      if (shade) shade.object.visible = person.active && this.raining && person.down === 0;
      if (!person.active) return;
      if (board) {
        // En tabla: parado arriba, sin pasos.
        this.position.set(person.sample.x, 0, person.sample.z);
        iso.snapToPixelGrid(this.position, board.object.position);
        board.setCameraYaw(iso.yawDeg);
        this.position.y = 0.3;
      } else {
        this.position.set(person.sample.x, 0, person.sample.z);
      }
      iso.snapToPixelGrid(this.position, sprite.object.position);
      const walking = person.moving && !board ? 1 + (Math.floor(person.walked / STRIDE) % WALK_FRAMES) : 0;
      const frame = person.down > 0 ? HURT_COLUMN : walking;
      sprite.setFrame(frame, FACINGS.indexOf(this.facingFor(person.sample.dirX, person.sample.dirZ)));
      sprite.setCameraYaw(iso.yawDeg);
      if (shade && this.raining && person.down === 0) {
        this.position.set(person.sample.x, 3.1, person.sample.z);
        iso.snapToPixelGrid(this.position, shade.object.position);
        shade.setCameraYaw(iso.yawDeg);
      }
    });
    for (const dog of this.dogs) {
      dog.sprite.object.visible = dog.owner.active;
      if (!dog.owner.active) continue;
      const s = this.crowd.trail(dog.owner, dog.back, dog.side, this.sample);
      this.position.set(s.x, 0, s.z);
      iso.snapToPixelGrid(this.position, dog.sprite.object.position);
      const frame = dog.owner.moving ? 1 + (Math.floor(dog.owner.walked / DOG_STRIDE) % 2) : 0;
      dog.sprite.setFrame(frame, FACINGS.indexOf(this.facingFor(s.dirX, s.dirZ)));
      dog.sprite.setCameraYaw(iso.yawDeg);
    }
  }

  /** Con lluvia se abren los paraguas. */
  setRain(amount: number) {
    this.raining = amount > 0.3;
    for (const shade of this.umbrellas.values()) shade.object.visible = this.raining;
  }

  setSunAzimuth(azimuthDeg: number) {
    for (const sprite of this.sprites) sprite.setSunAzimuth(azimuthDeg);
    for (const dog of this.dogs) dog.sprite.setSunAzimuth(azimuthDeg);
    for (const board of this.boards.values()) board.setSunAzimuth(azimuthDeg);
  }
}
