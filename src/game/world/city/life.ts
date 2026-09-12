import * as THREE from 'three';
import type { IsoCamera } from '@/game/core/camera';
import type { Palette } from '@/game/core/palette';
import { Billboard } from '@/game/entities/billboard';
import {
  FACINGS,
  FRAME_HEIGHT,
  FRAME_WIDTH,
  SHEET_COLUMNS,
  WALK_FRAMES,
  cachedCharacterSheet,
  type CharacterStyle,
  type Facing,
} from '@/game/entities/art/player-sheet';
import type { SwapColors } from '@/game/entities/palette-swap';
import { CharacterSprite } from '@/game/entities/sprite';
import { SPRITE_DEPTH_BIAS } from '../scene';
import { CAT_FRAME, FLYING_FLAMINGO_FRAME, PIGEON_FRAME, catSheet, flyingFlamingo, pigeonSheet } from './animals';
import * as art from './art';
import { BEACH, CHORI_CART, CITY_LIFE, GUIDE_PAGES, type CityProps } from './layout';
import { npcLook } from './npc-looks';
import { Pigeons, isFlying, isVisible } from './pigeons';
import { FlamingoFlight, catFrame, tangoTime } from './secrets';

/*
 * Lo que le da vida a la ciudad fuera del tránsito: palomas que se espantan, el guía
 * del spawn con su globo, el gato de un techo, el flamenco que sale a volar y la pareja
 * de tango de las 3 de la mañana.
 */

const GUIDE_RANGE = 7;
const GUIDE_PAGE_SECONDS = 3.5;
const CAT_RANGE = 9;
const FLAMINGO_Y = 8.7;

function character(p: Palette, style: CharacterStyle, swap: SwapColors, name: string) {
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
  sprite.object.name = name;
  return sprite;
}

export class CityLife {
  readonly objects: THREE.Object3D[] = [];
  private readonly pigeons = new Pigeons(CITY_LIFE.flocks);
  private readonly pigeonSprites: CharacterSprite[] = [];
  private readonly guide: CharacterSprite;
  private readonly guideBase = new THREE.Vector3(CITY_LIFE.guide.x, 0, CITY_LIFE.guide.z);
  private readonly bubble: Billboard;
  private readonly cat: Billboard;
  private readonly flamingo: Billboard | null = null;
  private readonly flamingoFlying: Billboard | null = null;
  private readonly flight: FlamingoFlight | null = null;
  private readonly tango: [CharacterSprite, CharacterSprite];
  private readonly boards: Billboard[] = [];
  private readonly statics: { sprite: CharacterSprite; base: THREE.Vector3; facing: Facing }[] = [];
  private readonly rod: Billboard;
  private readonly sprites: CharacterSprite[] = [];
  private readonly right = new THREE.Vector3();
  private readonly up = new THREE.Vector3();
  private readonly position = new THREE.Vector3();
  private guideNearSince = -1;
  private night = 0;
  private hours = 12;

  constructor(
    p: Palette,
    private readonly iso: IsoCamera,
    props: CityProps,
  ) {
    const pigeonCanvas = pigeonSheet(p);
    const birdSwap: SwapColors = { skin: p.peach, shirt: p.pink, hair: p.line, pants: p.violet };
    for (const _bird of this.pigeons.birds) {
      const sprite = new CharacterSprite({
        sheet: pigeonCanvas,
        columns: PIGEON_FRAME.columns,
        rows: 2,
        frameWidth: PIGEON_FRAME.width,
        frameHeight: PIGEON_FRAME.height,
        palette: p,
        swap: birdSwap,
        depthBias: SPRITE_DEPTH_BIAS,
      });
      sprite.object.name = 'paloma';
      this.pigeonSprites.push(sprite);
      this.sprites.push(sprite);
    }

    this.guide = character(
      p,
      { hair: 'corto', hat: 'gorra', build: 'robusto', bottom: 'short' },
      { skin: p.orange, shirt: p.amber, hair: p.night, pants: p.teal },
      'guia',
    );
    this.sprites.push(this.guide);
    this.bubble = this.board({
      canvas: art.speechBubble(p, GUIDE_PAGES),
      frames: GUIDE_PAGES.length,
      iso,
      x: CITY_LIFE.guide.x,
      y: 3.3,
      z: CITY_LIFE.guide.z,
      lit: false,
      castShadow: false,
      name: 'globo-guia',
    });
    this.bubble.mesh.visible = false;
    // El globo se lee siempre: no lo tapan las letras de la plaza ni el Obelisco.
    const bubbleMaterial = this.bubble.mesh.material;
    if (bubbleMaterial instanceof THREE.Material) bubbleMaterial.depthTest = false;
    this.bubble.mesh.renderOrder = 10;

    this.cat = this.board({
      canvas: catSheet(p),
      frames: CAT_FRAME.frames,
      iso,
      x: CITY_LIFE.cat.x,
      y: CITY_LIFE.cat.y,
      z: CITY_LIFE.cat.z,
      lit: true,
      castShadow: true,
      name: 'gato',
    });

    const perch = props.trafficLights.find((light) => light.flamingo);
    if (perch) {
      this.flamingo = this.board({ canvas: art.flamingo(p), frames: 2, iso, x: perch.x, y: FLAMINGO_Y, z: perch.z, lit: true, castShadow: true, name: 'flamenco' });
      this.flamingoFlying = this.board({
        canvas: flyingFlamingo(p),
        frames: FLYING_FLAMINGO_FRAME.frames,
        iso,
        x: perch.x,
        y: FLAMINGO_Y,
        z: perch.z,
        lit: true,
        castShadow: true,
        name: 'flamenco-volando',
      });
      this.flamingoFlying.mesh.visible = false;
      this.flight = new FlamingoFlight(perch.x, FLAMINGO_Y, perch.z, CITY_LIFE.flamingoFlight);
    }

    this.tango = [
      character(p, { hair: 'rapado', hat: 'sombrero', build: 'medio', bottom: 'pantalon' }, { skin: p.sand, shirt: p.night, hair: p.night, pants: p.night }, 'tango-el'),
      character(p, { hair: 'largo', hat: 'ninguno', build: 'medio', bottom: 'pollera' }, { skin: p.peach, shirt: p.coral, hair: p.night, pants: p.pink }, 'tango-ella'),
    ];
    this.sprites.push(...this.tango);
    for (const dancer of this.tango) dancer.object.visible = false;

    // Gente quieta: bañistas, el pescador con su caña y el parrillero del carrito.
    BEACH.people.forEach((person, i) => {
      const { style, swap } = npcLook(p, 700 + i);
      const sprite = character(p, { ...style, bottom: 'short', hat: i % 2 === 0 ? 'sombrero' : 'ninguno' }, swap, 'banista');
      this.statics.push({ sprite, base: new THREE.Vector3(person.x, 0, person.z), facing: person.facing });
    });
    this.statics.push({
      sprite: character(p, { hair: 'corto', hat: 'gorra', build: 'robusto', bottom: 'pantalon' }, { skin: p.sand, shirt: p.sky, hair: p.line, pants: p.panel }, 'pescador'),
      base: new THREE.Vector3(BEACH.fisherman.x, 0, BEACH.fisherman.z),
      facing: 'left',
    });
    this.rod = this.board({ canvas: art.fishingRod(p), frames: 2, iso, x: BEACH.fisherman.x, y: 0.6, z: BEACH.fisherman.z, lit: true, castShadow: false, name: 'cana', offsetRight: -1.3 });
    this.statics.push({
      sprite: character(p, { hair: 'rulos', hat: 'ninguno', build: 'robusto', bottom: 'pantalon' }, { skin: p.orange, shirt: p.cream, hair: p.night, pants: p.line }, 'parrillero'),
      base: new THREE.Vector3(CHORI_CART.x + 0.3, 0, CHORI_CART.z - 1),
      facing: 'down',
    });
    for (const { sprite } of this.statics) this.sprites.push(sprite);

    for (const sprite of this.sprites) this.objects.push(sprite.object);
    this.setView(iso);
  }

  private board(options: ConstructorParameters<typeof Billboard>[0]) {
    const board = new Billboard(options);
    this.boards.push(board);
    this.objects.push(board.mesh);
    return board;
  }

  update(deltaSeconds: number, timeSeconds: number, playerX: number, playerZ: number, playerMoving: boolean) {
    const iso = this.iso;
    iso.groundAxes(this.right, this.up);

    this.pigeons.update(deltaSeconds, playerX, playerZ);
    this.pigeons.birds.forEach((bird, i) => {
      const sprite = this.pigeonSprites[i];
      if (!sprite) return;
      sprite.object.visible = isVisible(bird);
      if (!sprite.object.visible) return;
      this.position.set(bird.x, bird.y, bird.z);
      iso.snapToPixelGrid(this.position, sprite.object.position);
      const across = bird.dirX * this.right.x + bird.dirZ * this.right.z;
      const column = isFlying(bird)
        ? 2 + (Math.floor(timeSeconds * 10 + bird.jitter * 2) % 2)
        : Math.floor(timeSeconds / 0.45 + bird.jitter * 7) % 4 === 0
          ? 1
          : 0;
      sprite.setFrame(column, across > 0 ? 1 : 0);
      sprite.setCameraYaw(iso.yawDeg);
    });

    // Guía: mira al jugador y le habla mientras está cerca, desde la primera página.
    const toGuideX = playerX - CITY_LIFE.guide.x;
    const toGuideZ = playerZ - CITY_LIFE.guide.z;
    const near = Math.hypot(toGuideX, toGuideZ) < GUIDE_RANGE;
    if (near && this.guideNearSince < 0) this.guideNearSince = timeSeconds;
    if (!near) this.guideNearSince = -1;
    this.bubble.mesh.visible = near;
    if (near) this.bubble.setFrame(Math.floor((timeSeconds - this.guideNearSince) / GUIDE_PAGE_SECONDS));
    const across = toGuideX * this.right.x + toGuideZ * this.right.z;
    const facing: Facing = !near || Math.abs(across) < 1 ? 'down' : across > 0 ? 'right' : 'left';
    this.guide.setFrame(0, FACINGS.indexOf(facing));

    this.rod.setFrame(Math.floor(timeSeconds * 1.2));

    const catNear =Math.hypot(playerX - CITY_LIFE.cat.x, playerZ - CITY_LIFE.cat.z) < CAT_RANGE;
    this.cat.setFrame(catFrame(timeSeconds, this.night > 0.5, catNear));

    if (this.flight && this.flamingo && this.flamingoFlying) {
      this.flight.update(deltaSeconds, playerMoving, playerX, playerZ);
      this.flamingo.mesh.visible = !this.flight.flying;
      this.flamingoFlying.mesh.visible = this.flight.flying;
      if (this.flight.flying) {
        this.flamingoFlying.setPosition(this.flight.x, this.flight.y, this.flight.z, iso);
        const heading = this.flight.dirX * this.right.x + this.flight.dirZ * this.right.z;
        this.flamingoFlying.setFrame((heading > 0 ? 2 : 0) + (Math.floor(timeSeconds * 5) % 2));
      } else {
        this.flamingo.setFrame(Math.floor(timeSeconds * 0.8));
      }
    }

    const dancing = tangoTime(this.hours);
    this.tango.forEach((dancer, i) => {
      dancer.object.visible = dancing;
      if (!dancing) return;
      // Frente a frente, acercándose y alejándose con el compás.
      const side = (i === 0 ? -1 : 1) * (0.55 + 0.2 * Math.sin(timeSeconds * 2.4));
      this.position.set(CITY_LIFE.tango.x + this.right.x * side, 0, CITY_LIFE.tango.z + this.right.z * side);
      iso.snapToPixelGrid(this.position, dancer.object.position);
      const step = 1 + (Math.floor(timeSeconds * 5 + i * 2) % WALK_FRAMES);
      dancer.setFrame(step, FACINGS.indexOf(i === 0 ? 'right' : 'left'));
      dancer.setCameraYaw(iso.yawDeg);
    });
  }

  setView(iso: IsoCamera) {
    for (const board of this.boards) board.setView(iso);
    iso.snapToPixelGrid(this.guideBase, this.guide.object.position);
    this.guide.setCameraYaw(iso.yawDeg);
    for (const { sprite, base, facing } of this.statics) {
      iso.snapToPixelGrid(base, sprite.object.position);
      sprite.setFrame(0, FACINGS.indexOf(facing));
      sprite.setCameraYaw(iso.yawDeg);
    }
  }

  setSunAzimuth(azimuthDeg: number) {
    for (const board of this.boards) board.setSunAzimuth(azimuthDeg);
    for (const sprite of this.sprites) sprite.setSunAzimuth(azimuthDeg);
  }

  setNight(amount: number) {
    this.night = amount;
  }

  setHours(hours: number) {
    this.hours = hours;
    // Los bañistas están de 8 a 20: de noche la playa queda vacía (el pescador sigue).
    const beach = hours >= 8 && hours < 20;
    for (const { sprite } of this.statics) if (sprite.object.name === 'banista') sprite.object.visible = beach;
  }
}
