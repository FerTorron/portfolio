import type GUI from 'lil-gui';
import * as THREE from 'three';
import { CAMERA_PITCH, CAMERA_YAW, PPU } from '@/game/core/camera';
import type { Engine } from '@/game/core/engine';
import type { Axis } from '@/game/core/input';
import { readPalette, type Palette } from '@/game/core/palette';
import {
  FACINGS,
  FRAME_HEIGHT,
  FRAME_WIDTH,
  SHEET_COLUMNS,
  cachedCharacterSheet,
  createPlayerSheet,
  type CharacterStyle,
} from '@/game/entities/art/player-sheet';
import { defaultSwapColors } from '@/game/entities/palette-swap';
import { Player } from '@/game/entities/player';
import { CharacterSprite } from '@/game/entities/sprite';
import type { CollisionGrid, Rect } from './collision';
import { Lighting } from './lighting';
import { ZoneMarkers } from './markers';
import type { Arma } from './city/weapons';
import type { Daylight } from './daylight';
import type { MinimapData } from './minimap';
import { ZoneTracker, type Zone } from './zones';

/*
 * Lo común a todas las escenas jugables: jugador, zonas, marcadores, luces, fog,
 * modos de cámara y ajustes del panel de debug. La escena de prueba y la ciudad
 * solo agregan su mundo.
 */

export type CameraMode = 'seguir' | 'paneo' | 'orbita' | 'quieta';
export type ShadowKind = 'suave' | 'dura';

export interface SceneSettings {
  render: { internalHeight: number; pixelated: boolean; normalEdge: number; depthEdge: number };
  camera: { mode: CameraMode; speed: number; snap: boolean };
  player: {
    speed: number;
    stride: number;
    showCollision: boolean;
    subpixel: boolean;
    depthBias: number;
    skin: string;
    shirt: string;
    hair: string;
    pants: string;
  };
  zones: { showMarkers: boolean };
  light: {
    elevation: number;
    azimuth: number;
    intensity: number;
    color: string;
    fillIntensity: number;
    fillSky: string;
    fillGround: string;
    shadows: ShadowKind;
  };
  /** near y far se miden desde el foco de la cámara, sobre el eje de visión. */
  fog: { enabled: boolean; near: number; far: number; color: string };
}

export interface SceneWorld {
  collision: CollisionGrid;
  zones: readonly Zone[];
  spawn: { readonly x: number; readonly z: number };
  /** Mitad del lado de la cámara de sombra, en unidades. */
  shadowExtent: number;
  /** La cámara de sombra acompaña al foco (mapas más grandes que su cobertura). */
  followShadows: boolean;
  /** El foco no se acerca a estos bordes tanto como para mostrar el vacío. */
  cameraBounds: { minX: number; maxX: number; minZ: number; maxZ: number } | null;
  adjustSettings?: (settings: SceneSettings, palette: Palette) => void;
}

export interface AmbienceLevels {
  trafico: number;
  olas: number;
  grillos: number;
  /** Murmullo de la gente en la plaza. */
  plaza: number;
}

export type StreetSoundKind =
  | 'auto'
  | 'colectivo'
  | 'moto'
  | 'timbreBici'
  | 'bocina'
  | 'bocinaDoble'
  | 'bocinaColectivo'
  | 'ladrido'
  | 'puertaColectivo'
  | 'avion';

/** Sonido puntual de la calle: qué es, qué tan fuerte (0 a 1) y de qué lado (-1 izquierda, 1 derecha). */
export interface StreetSound {
  kind: StreetSoundKind;
  volume: number;
  pan: number;
}

/** Lo que usan Game.tsx y el panel de debug de cualquier escena. */
export interface GameScene {
  readonly settings: SceneSettings;
  readonly lighting: Lighting;
  readonly collision: CollisionGrid;
  readonly player: Player;
  readonly zones: ZoneTracker;
  readonly markers: ZoneMarkers;
  /** Solo las escenas con mapa para el minimapa. */
  readonly minimap?: MinimapData;
  /** Multiplica el tiempo del mundo (tránsito, peatones, animaciones), no el del jugador. */
  worldTimeScale: number;
  update(deltaSeconds: number, axis: Axis): void;
  resetPlayer(): void;
  /** Peinado, gorro, contextura y lo que lleva abajo: cambia la hoja del sprite. */
  setPlayerStyle(style: CharacterStyle): void;
  /** Gira la vista 90°: 1 hacia la derecha (R), -1 hacia la izquierda (Q). */
  rotateView(direction: 1 | -1): void;
  applyRender(): void;
  applyCamera(): void;
  applyPlayer(): void;
  applyZones(): void;
  applyLight(): void;
  applyFog(): void;
  /** Controles propios de la escena para el panel de debug. */
  addDebugControls?(gui: GUI): void;
  /** Luz, niebla y luces de la ciudad para una hora del día (0 a 24). Solo escenas con ciclo de día. */
  setTimeOfDay?(hours: number): Daylight;
  /** Intensidad de la lluvia (0 a 1). Solo escenas con clima. */
  setWeather?(intensity: number): void;
  /** Volumen de cada capa del ambiente (0 a 1) según dónde está el jugador. */
  ambience?(): AmbienceLevels;
  /** Autos que pasaron cerca y bocinas desde la última consulta. */
  consumeStreetSounds?(): readonly StreetSound[];
  /** Lleva al jugador a un punto con la cámara ya encima (viajes y recorrido rápido). */
  teleportPlayer(x: number, z: number): void;
  /** Dónde queda la zona de un lugar, si esta escena la tiene. */
  placeAt(ubicacion: string): { x: number; z: number } | null;
  /** Id de la parada de colectivo o boca de subte junto a ese punto. Solo escenas con transporte. */
  transitAt?(x: number, z: number): string | null;
  /** Figuritas ya juntadas: no se dibujan ni se vuelven a juntar. */
  setCollectedStickers?(ids: readonly string[]): void;
  /** Figuritas que el jugador pisó desde la última consulta. */
  consumeStickers?(): readonly string[];
  /** Modo Martín: el arma en uso (null con el modo apagado). */
  setArma?(arma: Arma | null): void;
  /** Modo Martín: pega o tira con el arma; qué tiene que sonar, o null si todavía no estaba lista. */
  attack?(arma: Arma, aim?: { x: number; z: number } | null): 'pina' | 'aire' | 'disparo' | 'rafaga' | 'bazuca' | null;
  /** Modo Martín: bajas y explosiones desde la última consulta. */
  consumeCombat?(): { bajas: number; explosiones: number };
  /** Modo liviano: sin sombras, con menos gente, autos y lluvia. Solo escenas que lo necesitan. */
  setLiviano?(on: boolean): void;
  /** Lo que Engine.dispose no encuentra solo (texturas guardadas en uniforms). */
  dispose?(): void;
}

const DEG = Math.PI / 180;
/** Duración del giro de 90°. Mientras gira los bordes vibran; quieta, la vista vuelve a ser pixel perfect. */
const TURN_SECONDS = 0.35;
/**
 * Cuánto se adelanta el sprite hacia la cámara para no meterse en las paredes.
 * Medido: sin sesgo se mete en el muro; desde 0.1 no. Con 0.5 o más queda
 * delante de hojas de palmera que deberían taparlo.
 */
export const SPRITE_DEPTH_BIAS = 0.25;
const NO_OBSTACLES: readonly Rect[] = [];

export function defaultSettings(p: Palette): SceneSettings {
  const sunColor = new THREE.Color(p.orange).lerp(new THREE.Color(p.cream), 0.35);
  const swap = defaultSwapColors(p);
  return {
    render: { internalHeight: 270, pixelated: true, normalEdge: 0, depthEdge: 0 },
    camera: { mode: 'seguir', speed: 1, snap: true },
    player: {
      speed: 5,
      stride: 0.45,
      showCollision: false,
      subpixel: false,
      depthBias: SPRITE_DEPTH_BIAS,
      ...swap,
    },
    zones: { showMarkers: true },
    // Elegidos comparando capturas: piso luminoso, fachadas sin quemarse y sombras
    // turquesa suaves (con --teal puro la sombra sobre la arena se ve verde).
    light: {
      elevation: 22,
      azimuth: -30,
      intensity: 6,
      color: `#${sunColor.getHexString()}`,
      fillIntensity: 1.4,
      fillSky: p.sky,
      fillGround: p.peach,
      // PCF ('suave') rota sus muestras con ruido anclado a gl_FragCoord: al desplazarse
      // la cámara las penumbras hierven aunque haya snap. BasicShadowMap cumple la regla 2.
      shadows: 'dura',
    },
    fog: { enabled: true, near: 12, far: 50, color: p.orange },
  };
}

export abstract class BaseScene<W extends SceneWorld = SceneWorld> implements GameScene {
  readonly settings: SceneSettings;
  readonly lighting: Lighting;
  readonly collision: CollisionGrid;
  readonly player: Player;
  readonly zones: ZoneTracker;
  readonly markers: ZoneMarkers;
  worldTimeScale = 1;

  protected readonly palette: Palette;
  protected time = 0;
  private readonly collisionOverlay: THREE.InstancedMesh;
  private readonly fog: THREE.Fog;
  private phase = 0;
  private orbitYaw = CAMERA_YAW;
  /** Giro de destino: siempre 45° más un múltiplo de 90°, así los carteles y sprites quedan 1:1. */
  private viewYaw = CAMERA_YAW;
  private turnFrom = CAMERA_YAW;
  private turnElapsed = TURN_SECONDS;
  private readonly axisRight = new THREE.Vector3();
  private readonly axisUp = new THREE.Vector3();
  /** Cuánto más alto se ve que el objetivo del render (1 sin zoom, 2 con la cámara alejada al máximo). */
  private zoom = 1;

  protected constructor(
    protected readonly engine: Engine,
    protected readonly world: W,
  ) {
    this.palette = readPalette();
    this.settings = defaultSettings(this.palette);
    world.adjustSettings?.(this.settings, this.palette);
    this.collision = world.collision;
    this.zones = new ZoneTracker(world.zones);

    const scene = engine.scene;
    this.collisionOverlay = createCollisionOverlay(this.collision, this.palette);
    scene.add(this.collisionOverlay);

    this.markers = new ZoneMarkers(world.zones, this.palette);
    scene.add(this.markers.rings, this.markers.arrows);

    const { skin, shirt, hair, pants } = this.settings.player;
    const sprite = new CharacterSprite({
      sheet: createPlayerSheet(this.palette),
      columns: SHEET_COLUMNS,
      rows: FACINGS.length,
      frameWidth: FRAME_WIDTH,
      frameHeight: FRAME_HEIGHT,
      palette: this.palette,
      swap: { skin, shirt, hair, pants },
      depthBias: SPRITE_DEPTH_BIAS,
    });
    sprite.object.name = 'jugador';
    scene.add(sprite.object);
    this.player = new Player(sprite);

    this.lighting = new Lighting(scene, world.shadowExtent);
    this.fog = new THREE.Fog(this.palette.orange, 0, 1);
  }

  /** Cada escena lo llama al final de su constructor, con su mundo ya agregado. */
  protected finishSetup() {
    this.applyRender();
    this.applyCamera();
    this.applyPlayer();
    this.applyZones();
    this.applyLight();
    this.applyFog();
    this.resetPlayer();
    this.engine.iso.focus.copy(this.player.position);
    this.clampFocus();
    this.markers.update(this.engine.iso, 0);
  }

  update(deltaSeconds: number, axis: Axis) {
    const { mode, speed } = this.settings.camera;
    const iso = this.engine.iso;
    // El mundo puede ir más rápido que el jugador (reloj acelerado); la cámara y el jugador no.
    const worldDelta = deltaSeconds * this.worldTimeScale;
    this.time += worldDelta;

    // Con la cámara alejada se ve más mundo: la sombra y la niebla lo acompañan.
    const zoom = this.engine.grid.visibleHeight / this.settings.render.internalHeight;
    if (Math.abs(zoom - this.zoom) > 1e-3) {
      this.zoom = zoom;
      this.lighting.setExtent(this.world.shadowExtent * Math.max(1, zoom));
      this.applyFog();
      this.onZoomChanged(zoom);
    }

    // Los ángulos se actualizan antes que el jugador: su sprite se redondea con la base de la cámara.
    if (mode === 'orbita') {
      // Órbita continua del panel de debug: con el ángulo cambiando los bordes vibran aunque haya snap.
      this.orbitYaw = (this.orbitYaw + deltaSeconds * speed * 8) % 360;
      iso.setAngles(CAMERA_PITCH, this.orbitYaw);
    } else if (this.turnElapsed < TURN_SECONDS) {
      this.turnElapsed = Math.min(TURN_SECONDS, this.turnElapsed + deltaSeconds);
      const t = this.turnElapsed / TURN_SECONDS;
      const eased = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
      if (t >= 1) {
        this.viewYaw = ((this.viewYaw % 360) + 360) % 360;
        iso.setAngles(CAMERA_PITCH, this.viewYaw);
      } else {
        iso.setAngles(CAMERA_PITCH, this.turnFrom + (this.viewYaw - this.turnFrom) * eased);
      }
    }

    this.updateWorld(worldDelta);
    this.player.update(deltaSeconds, axis, iso, this.collision, this.obstacles());

    if (mode === 'seguir') {
      iso.focus.copy(this.player.position);
      this.clampFocus();
    } else if (mode === 'paneo') {
      // Recorrido lento alrededor del spawn.
      this.phase += deltaSeconds * speed;
      const along = Math.sin(this.phase * 0.21) * 10;
      const across = Math.sin(this.phase * 0.13 + 1) * 6;
      iso.groundAxes(this.axisRight, this.axisUp);
      iso.focus
        .set(this.world.spawn.x, 0, this.world.spawn.z)
        .addScaledVector(this.axisUp, along)
        .addScaledVector(this.axisRight, across);
    } else if (mode === 'orbita') {
      iso.focus.set(this.world.spawn.x, 0, this.world.spawn.z);
    }

    if (this.world.followShadows) this.lighting.follow(iso.focus);
    this.markers.update(iso, this.time);
  }

  resetPlayer() {
    this.player.teleport(this.world.spawn.x, this.world.spawn.z, this.engine.iso);
  }

  teleportPlayer(x: number, z: number) {
    this.player.teleport(x, z, this.engine.iso);
    this.engine.iso.focus.copy(this.player.position);
    this.clampFocus();
    this.markers.update(this.engine.iso, this.time);
  }

  placeAt(ubicacion: string) {
    const zone = this.world.zones.find((z) => z.ubicacion === ubicacion);
    return zone ? { x: zone.x, z: zone.z } : null;
  }

  setPlayerStyle(style: CharacterStyle) {
    this.player.sprite.setSheet(cachedCharacterSheet(this.palette, style));
  }

  rotateView(direction: 1 | -1) {
    if (this.settings.camera.mode === 'orbita') return;
    // Tocar de nuevo a mitad de un giro suma otro: arranca desde el ángulo actual.
    this.turnFrom = this.engine.iso.yawDeg;
    this.viewYaw += 90 * direction;
    this.turnElapsed = 0;
  }

  applyRender() {
    const { internalHeight, pixelated, normalEdge, depthEdge } = this.settings.render;
    const engine = this.engine;
    engine.pixelated = pixelated;
    engine.pipeline.pixelPass.normalEdgeStrength = normalEdge;
    engine.pipeline.pixelPass.depthEdgeStrength = depthEdge;
    engine.setTargetInternalHeight(internalHeight);
  }

  applyCamera() {
    const iso = this.engine.iso;
    iso.snap = this.settings.camera.snap;
    if (this.settings.camera.mode !== 'orbita') {
      this.viewYaw = ((this.viewYaw % 360) + 360) % 360;
      this.turnElapsed = TURN_SECONDS;
      this.orbitYaw = this.viewYaw;
      iso.setAngles(CAMERA_PITCH, this.viewYaw);
      this.player.syncSprite(iso);
    }
  }

  applyPlayer() {
    const s = this.settings.player;
    this.player.speed = s.speed;
    this.player.stride = s.stride;
    this.collisionOverlay.visible = s.showCollision;
    this.engine.subpixel = s.subpixel;
    this.player.sprite.setDepthBias(s.depthBias);
    this.player.sprite.setSwapColors({ skin: s.skin, shirt: s.shirt, hair: s.hair, pants: s.pants });
  }

  applyZones() {
    this.markers.setVisible(this.settings.zones.showMarkers);
  }

  applyLight() {
    const light = this.settings.light;
    this.lighting.setSun(light);
    this.lighting.setFill({
      intensity: light.fillIntensity,
      skyColor: light.fillSky,
      groundColor: light.fillGround,
    });
    if (this.world.followShadows) this.lighting.follow(this.engine.iso.focus);
    this.player.sprite.setSunAzimuth(light.azimuth);
    this.onSunChanged(light.azimuth);

    const shadowMap = this.engine.renderer.shadowMap;
    const type = light.shadows === 'dura' ? THREE.BasicShadowMap : THREE.PCFShadowMap;
    if (shadowMap.type !== type) {
      shadowMap.type = type;
      this.invalidateMaterials();
    }
  }

  applyFog() {
    const { enabled, near, far, color } = this.settings.fog;
    const distance = this.engine.iso.distance;
    this.fog.color.set(color);
    const reach = Math.max(1, this.zoom);
    this.fog.near = distance + near * reach;
    this.fog.far = distance + Math.max(far, near + 0.1) * reach;

    const scene = this.engine.scene;
    const next = enabled ? this.fog : null;
    if (scene.fog !== next) {
      scene.fog = next;
      this.invalidateMaterials();
    }
  }

  /** Mundo propio de la escena que se mueve (tránsito, peatones, agua). */
  protected updateWorld(_deltaSeconds: number) {}

  /** Cajas que se mueven y frenan al jugador. */
  protected obstacles(): readonly Rect[] {
    return NO_OBSTACLES;
  }

  /** Para sprites propios de la escena que proyectan sombra hacia el sol. */
  protected onSunChanged(_azimuthDeg: number) {}

  /** Para lo que depende de cuánto se ve (la lluvia cubre toda la pantalla). */
  protected onZoomChanged(_zoom: number) {}

  /**
   * El foco no se acerca a los bordes del mapa lo suficiente para que una esquina de
   * la pantalla muestre el vacío. La esquina más lejana sobre cada eje del mundo está
   * a (medio ancho visible + profundidad de piso visible) · √½.
   */
  protected clampFocus() {
    const bounds = this.world.cameraBounds;
    if (!bounds) return;
    const iso = this.engine.iso;
    const grid = this.engine.grid;
    const halfWidth = grid.visibleWidth / PPU / 2;
    const groundHalfDepth = grid.visibleHeight / PPU / 2 / Math.sin(iso.pitchDeg * DEG);
    const reach = (halfWidth + groundHalfDepth) * Math.SQRT1_2 + 1;
    const clamp = (value: number, min: number, max: number) => (min > max ? (min + max) / 2 : Math.min(max, Math.max(min, value)));
    iso.focus.x = clamp(iso.focus.x, bounds.minX + reach, bounds.maxX - reach);
    iso.focus.z = clamp(iso.focus.z, bounds.minZ + reach, bounds.maxZ - reach);
  }

  /** Fog y tipo de sombra forman parte del shader: los materiales se recompilan. */
  protected invalidateMaterials() {
    this.engine.scene.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      const materials: THREE.Material[] = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) material.needsUpdate = true;
      if (object.customDepthMaterial) object.customDepthMaterial.needsUpdate = true;
    });
  }
}

/** Celdas bloqueadas pintadas sobre el piso (solo debug, apagado por defecto). */
function createCollisionOverlay(grid: CollisionGrid, p: Palette) {
  const cells = grid.blockedCells();
  const geometry = new THREE.PlaneGeometry(grid.cellSize, grid.cellSize).rotateX(-Math.PI / 2);
  const material = new THREE.MeshBasicMaterial({
    color: p.pink,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  });
  const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, cells.length));
  const matrix = new THREE.Matrix4();
  cells.forEach(({ col, row }, i) => {
    mesh.setMatrixAt(
      i,
      matrix.makeTranslation(
        grid.originX + (col + 0.5) * grid.cellSize,
        0.03,
        grid.originZ + (row + 0.5) * grid.cellSize,
      ),
    );
  });
  mesh.count = cells.length;
  mesh.name = 'debug-colisiones';
  mesh.visible = false;
  return mesh;
}

export { DEG as SCENE_DEG };
