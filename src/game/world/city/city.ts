import * as THREE from 'three';
import type { IsoCamera } from '@/game/core/camera';
import type { Engine } from '@/game/core/engine';
import { PLAYER_FOOTPRINT } from '@/game/entities/player';
import type { Rect } from '../collision';
import type { MinimapData } from '../minimap';
import { Cutaway } from '../cutaway';
import { BaseScene, type AmbienceLevels, type SceneWorld } from '../scene';
import { ambienceAt } from './ambience';
import { crowdDensity, deliveryDensity, trafficDensity } from './street-rhythm';
import { StreetSounds } from './street-sound';
import { stickerAt } from './stickers';
import { StickersView } from './stickers-view';
import { StreetLights } from './street-lights';
import { transitAt as transitStopAt } from './transit';
import { PlanesView } from './planes-view';
import { pickTarget, reactionFor } from './punch';
import { PunchView } from './punch-view';
import { WeaponView } from './weapon-view';
import { BLAST_RADIUS, PANIC_RADIUS, ROCKET_SPEED, WEAPONS, blastTargets, rayTarget, rotate, type Arma } from './weapons';

/** Qué tiene que sonar después de un ataque. */
export type AttackSound = 'pina' | 'aire' | 'disparo' | 'rafaga' | 'bazuca';
/** A cuánto del jugador queda la boca del arma (pasando la mano): de ahí sale el fogonazo. */
const MUZZLE = 1.75;
/** Sin mouse: coseno del cono en el que el tiro busca solo al más cercano (unos 25°). */
const AIM_ASSIST = 0.9;
/** Cohete: pasos de chequeo y a cuánto de alguien explota. */
const ROCKET_STEP = 0.4;
const ROCKET_HIT = 0.75;

interface Rocket {
  x: number;
  z: number;
  dirX: number;
  dirZ: number;
  traveled: number;
}

interface Target {
  x: number;
  z: number;
  /** Le pega: devuelve la página del globo de queja, -1 si toca la que rota o null si no se queja (lo bajaron). */
  hit: () => number | null;
}

/** Segundos entre ladridos de los perros que andan cerca. */
const BARK_EVERY = [14, 34] as const;
import { daylightAt } from '../daylight';
import { BusStopQueues } from './bus-stops';
import { BusStopsView } from './bus-stops-view';
import { addWindowGlow, createBuildingsMesh, createFacadeAtlas } from './facades';
import { CityGround } from './ground';
import { createLandmarks, type Landmarks } from './landmarks';
import { CityLife } from './life';
import { EdgeFade } from '../edge-fade';
import { CITY_SPAWN, CITY_ZONES, EDGE_FADE, FLOOR_HEIGHT, MAP } from './layout';
import { buildMinimapData } from './minimap-data';
import { createCityPalms, type PalmWind } from './palm';
import { Rain } from './rain';
import { Pedestrians } from './pedestrians';
import { PedestriansView } from './pedestrians-view';
import { buildCityData, type CityData } from './tilemap';
import { Traffic } from './traffic';
import { TrafficView } from './traffic-view';

/*
 * Vice Aires: la 9 de Julio con el Obelisco, locales, tránsito y peatones.
 * Es la escena por defecto de /vice-aires.
 */

/** Carteles y objetos pegados a un edificio o sobre su techo: se cortan junto con él. */
const CUT_WITH_BUILDING = new Set([
  'logo-reclee',
  'cartel-reclee',
  'cartel-lavadero',
  'cartel-palteria',
  'palta',
  'marquesina-odex',
  'neon-blue-hour',
  'camara',
  'cartel-taller',
  'cartel-techo',
  'gato',
  'mural',
  'cartel-kiosco',
  'cartel-club',
  'cartel-ferreteria',
]);

/** Paso máximo de la simulación de la calle, en segundos. */
const SIM_STEP = 1 / 20;

interface CityWorld extends SceneWorld {
  data: CityData;
}

function cityWorld(): CityWorld {
  const data = buildCityData();
  return {
    data,
    collision: data.collision,
    zones: CITY_ZONES,
    spawn: CITY_SPAWN,
    shadowExtent: 56,
    followShadows: true,
    cameraBounds: { minX: MAP.minX, maxX: MAP.maxX, minZ: MAP.minZ, maxZ: MAP.maxZ },
    adjustSettings: (settings) => {
      settings.render.internalHeight = 360;
      settings.light.elevation = 32;
      settings.light.azimuth = 20;
      settings.light.fillIntensity = 2.3;
      settings.fog.near = 24;
      settings.fog.far = 90;
    },
  };
}

export class City extends BaseScene<CityWorld> {
  readonly traffic: Traffic;
  readonly crowd: Pedestrians;
  readonly busStops: BusStopQueues;
  readonly cutaway: Cutaway;
  private readonly screenRight = new THREE.Vector3();
  private readonly screenUp = new THREE.Vector3();
  readonly minimap: MinimapData;
  private readonly ground: CityGround;
  private readonly landmarks: Landmarks;
  private readonly life: CityLife;
  private readonly palmWind: PalmWind;
  private readonly rain: Rain;
  private rainAmount = 0;
  /** Lluvia con la que se calculó la luz por última vez, y la hora. */
  private litRain = 0;
  private lastHours = 18;
  private nightAmount = 0;
  private liviano = false;
  private readonly ambienceLevels: AmbienceLevels = { trafico: 0, olas: 0, grillos: 0, plaza: 0 };
  private readonly streetSounds = new StreetSounds();
  private readonly stickers: StickersView;
  private collectedStickers = new Set<string>();
  private pendingStickers: string[] = [];
  private readonly planes: PlanesView;
  private readonly punchView: PunchView;
  private readonly punchDir = new THREE.Vector3();
  /** Piñas que dio: la frase del que la recibe va rotando. */
  private punches = 0;
  private readonly weaponView: WeaponView;
  /** Arma del modo Martín (null: modo apagado, se ve sin arma). */
  private arma: Arma | null = null;
  /** Hasta cuándo (segundos de reloj real) no se puede volver a tirar. */
  private readyAt = 0;
  private readonly rockets: Rocket[] = [];
  private readonly rayOut = { along: 0 };
  private bajasPendientes = 0;
  private explosionesPendientes = 0;
  private barkIn: number = BARK_EVERY[0];
  private readonly wasBoarding: boolean[] = [];
  private readonly trafficView: TrafficView;
  private readonly crowdView: PedestriansView;
  private readonly busStopsView: BusStopsView;
  private readonly windowGlow: { setNight(amount: number): void };
  private readonly streetLights: StreetLights;
  private readonly edgeFade = new EdgeFade(MAP, EDGE_FADE);
  private readonly playerRect = { minX: 0, maxX: 0, minZ: 0, maxZ: 0 };
  private lastViewYaw: number;
  /** Los vehículos esperan al jugador y a los peatones; los peatones, al jugador y a los vehículos. */
  private readonly trafficBlockers: readonly Rect[];
  private readonly crowdBlockers: readonly Rect[];
  private readonly obstacleList: readonly Rect[];

  constructor(engine: Engine) {
    super(engine, cityWorld());
    const scene = engine.scene;
    const { tiles, plaza, buildings, props } = this.world.data;
    this.minimap = buildMinimapData(this.world.data, CITY_ZONES, this.palette);

    this.ground = new CityGround(tiles, plaza, this.palette);
    scene.add(this.ground.mesh);
    const buildingsMesh = createBuildingsMesh(buildings, createFacadeAtlas(this.palette));
    scene.add(buildingsMesh);
    const { mesh: palms, wind } = createCityPalms(this.palette, props.palms);
    this.palmWind = wind;
    scene.add(palms);
    this.rain = new Rain(this.palette);
    for (const object of this.rain.objects) scene.add(object);

    this.landmarks = createLandmarks(this.palette, engine.iso, buildings, props);
    this.lastViewYaw = engine.iso.yawDeg;
    for (const object of this.landmarks.objects) scene.add(object);
    this.life = new CityLife(this.palette, engine.iso, props);
    for (const object of this.life.objects) scene.add(object);
    this.stickers = new StickersView(this.palette, engine.iso);
    for (const object of this.stickers.objects) scene.add(object);
    this.planes = new PlanesView(this.palette, engine.iso);
    scene.add(this.planes.mesh);

    this.traffic = new Traffic();
    this.trafficView = new TrafficView(this.palette, this.traffic);
    for (const mesh of this.trafficView.meshes) scene.add(mesh);

    this.crowd = new Pedestrians();
    this.crowdView = new PedestriansView(this.palette, this.crowd);
    for (const object of this.crowdView.objects) scene.add(object);

    this.punchView = new PunchView(this.palette, engine.iso);
    for (const object of this.punchView.objects) scene.add(object);
    this.weaponView = new WeaponView(this.palette, engine.iso);
    for (const object of this.weaponView.objects) scene.add(object);

    this.busStops = new BusStopQueues(props.busStops.length);
    this.busStopsView = new BusStopsView(this.palette, props.busStops, this.busStops, engine.iso);
    for (const object of this.busStopsView.objects) scene.add(object);

    // Los rects se actualizan en el lugar: las listas se arman una sola vez.
    this.obstacleList = [...this.traffic.rects, ...this.crowd.rects];
    this.trafficBlockers = [this.playerRect, ...this.crowd.rects];
    this.crowdBlockers = [this.playerRect, ...this.traffic.rects];

    // Cuando un edificio tapa al jugador se corta hasta un zócalo, con lo de su techo y los
    // carteles de su fachada. El Obelisco no: es angosto y casi nunca tapa entero.
    this.windowGlow = addWindowGlow(buildingsMesh, this.palette);
    this.cutaway = new Cutaway(
      buildings.map((b) => ({ x0: b.x0, z0: b.z0, x1: b.x1, z1: b.z1, body: b.floors * FLOOR_HEIGHT, top: b.floors * FLOOR_HEIGHT + 6 })),
    );
    const p = this.palette;
    this.cutaway.attach(buildingsMesh, { interior: { wall: p.cream, stripe: p.sand, trim: p.orange, cap: p.night } });
    const furniture = scene.getObjectByName('mobiliario');
    if (furniture instanceof THREE.Mesh) this.cutaway.attach(furniture);
    for (const object of [...this.landmarks.objects, ...this.life.objects]) {
      if (!(object instanceof THREE.Mesh) || !CUT_WITH_BUILDING.has(object.name)) continue;
      // Se corta con el edificio que tiene al lado: su origen está a medio ancho girado de la pared.
      object.geometry.computeBoundingBox();
      const box = object.geometry.boundingBox;
      const halfWidth = box ? (box.max.x - box.min.x) / 2 : 0;
      this.cutaway.attach(object, { anchored: true, margin: halfWidth * Math.SQRT1_2 + 0.65 });
    }

    // Los bordes lejanos del mapa se desvanecen contra el cielo: piso, edificios y lo que se mueve cerca.
    this.edgeFade.attach(buildingsMesh.material);
    this.edgeFade.attach(palms.material);
    for (const name of ['mobiliario', 'faroles-lampara', 'faroles-luz-piso', 'luces-semaforo']) {
      const object = scene.getObjectByName(name);
      if (object instanceof THREE.Mesh) this.edgeFade.attach(object.material);
    }
    for (const mesh of this.trafficView.meshes) this.edgeFade.attach(mesh.material);

    // De noche los faroles y los faros iluminan a la gente, los autos, el mobiliario y las fachadas.
    this.streetLights = new StreetLights(this.palette, props.lamps);
    scene.traverse((object) => {
      if (!(object instanceof THREE.Mesh) || !(object.material instanceof THREE.MeshLambertMaterial)) return;
      if (object.material.customProgramCacheKey().startsWith('vice-aires-sprite')) this.streetLights.attach(object.material, 'origen');
    });
    for (const mesh of this.trafficView.meshes) {
      if (mesh.name !== 'transito-luces-piso') this.streetLights.attach(mesh.material as THREE.Material, 'origen');
    }
    this.streetLights.attach(buildingsMesh.material, 'superficie');
    if (furniture instanceof THREE.Mesh) this.streetLights.attach(furniture.material as THREE.Material, 'superficie');
    this.applyViewFacing(engine.iso.yawDeg);

    this.finishSetup();
    this.trafficView.update(engine.iso);
    this.crowdView.update(engine.iso);
  }

  protected override updateWorld(deltaSeconds: number) {
    const iso = this.engine.iso;
    this.ground.update(this.time);
    this.landmarks.update(this.time);
    // Con lluvia sopla más: las copas se mueven hasta tres píxeles.
    this.palmWind.update(this.time, 0.35 + 0.65 * this.rainAmount, iso.yawDeg);
    this.rain.update(deltaSeconds, iso);
    if (iso.yawDeg !== this.lastViewYaw) {
      this.landmarks.setView(iso);
      this.busStopsView.setView(iso);
      this.life.setView(iso);
      this.applyViewFacing(iso.yawDeg);
      this.lastViewYaw = iso.yawDeg;
    }

    const { x, z } = this.player.position;
    this.playerRect.minX = x - PLAYER_FOOTPRINT.halfX;
    this.playerRect.maxX = x + PLAYER_FOOTPRINT.halfX;
    this.playerRect.minZ = z - PLAYER_FOOTPRINT.halfZ;
    this.playerRect.maxZ = z + PLAYER_FOOTPRINT.halfZ;
    this.life.update(deltaSeconds, this.time, x, z, this.player.frame !== 0);
    iso.groundAxes(this.screenRight, this.screenUp);
    this.cutaway.update(deltaSeconds, this.player.sprite.object.position, iso.camera, this.screenRight);
    // Los vehículos y la gente que sobran a esta hora entran y salen lejos del jugador.
    this.traffic.focusX = x;
    this.traffic.focusZ = z;
    this.crowd.focusX = x;
    this.crowd.focusZ = z;
    // Con el mundo acelerado un frame puede durar varias décimas: se simula en pasos
    // cortos, así nadie se saltea un semáforo ni se mete en otro.
    const steps = Math.max(1, Math.ceil(deltaSeconds / SIM_STEP));
    const step = deltaSeconds / steps;
    for (let i = 0; i < steps; i++) {
      const t = this.time - deltaSeconds + step * (i + 1);
      this.traffic.update(step, t, this.trafficBlockers);
      this.crowd.update(step, t, this.crowdBlockers);
      this.busStops.update(step, this.traffic.stopBoarding);
    }
    this.trafficView.update(iso);
    this.streetLights.update(iso.focus.x, iso.focus.z, this.traffic.vehicles);
    this.crowdView.update(iso);
    this.punchView.update(deltaSeconds, iso);
    this.updateCombat(deltaSeconds, iso);
    this.busStopsView.update();
    this.streetSounds.update(deltaSeconds, this.traffic.vehicles, this.traffic.honkers, this.traffic.density, x, z, this.screenRight);
    this.traffic.honkers.length = 0;

    // Figuritas: tiradas en el piso hasta que el jugador pasa por encima.
    this.stickers.update(this.time, iso);
    const sticker = stickerAt(x, z, this.collectedStickers);
    if (sticker) {
      this.collectedStickers.add(sticker.id);
      this.pendingStickers.push(sticker.id);
      this.stickers.setCollected(this.collectedStickers);
    }

    // Un avión alto cada tanto, con su rumor.
    if (this.planes.update(deltaSeconds, this.time, x, z, iso, this.screenRight)) this.streetSounds.emitNear('avion', x, z, x, z, this.screenRight, 1, 0.9);
    // Algún perro que ladra cerca.
    this.barkIn -= deltaSeconds;
    if (this.barkIn <= 0) {
      this.barkIn = BARK_EVERY[0] + Math.random() * (BARK_EVERY[1] - BARK_EVERY[0]);
      const walker = this.crowd.people.find((p) => p.active && p.dogs > 0 && Math.hypot(p.sample.x - x, p.sample.z - z) < 18);
      if (walker) this.streetSounds.emitNear('ladrido', walker.sample.x, walker.sample.z, x, z, this.screenRight, 22);
    }
    // La puerta del colectivo cuando empieza a subir la gente en una parada cercana.
    this.world.data.props.busStops.forEach((stop, i) => {
      const boarding = this.traffic.stopBoarding[i] === true;
      if (boarding && !this.wasBoarding[i]) this.streetSounds.emitNear('puertaColectivo', stop.x, stop.z, x, z, this.screenRight, 26);
      this.wasBoarding[i] = boarding;
    });
  }

  /** El arma del modo Martín, o null con el modo apagado. */
  setArma(arma: Arma | null) {
    this.arma = arma;
    if (!arma) this.rockets.length = 0;
  }

  /**
   * Modo Martín: pega o tira con el arma hacia donde mira el jugador. El puño sienta a la
   * gente (se levanta y corre); las balas y la bazuca la bajan. null si el arma todavía no
   * está lista.
   */
  attack(arma: Arma, aim: { x: number; z: number } | null = null): AttackSound | null {
    const now = performance.now() / 1000;
    const weapon = WEAPONS[arma];
    if (now < this.readyAt) return null;
    this.readyAt = now + weapon.cooldown;
    const iso = this.engine.iso;
    const { x, z } = this.player.position;
    const dir = this.aimDirection(arma, aim, x, z);
    this.player.strike(iso, weapon.pose);

    if (weapon.kind === 'cuerpo') {
      const targets = this.targets(x, z, false);
      const target = targets[pickTarget(x, z, dir.x, dir.z, targets)];
      if (!target) return 'aire';
      this.complain(target, x, z);
      return 'pina';
    }

    // Con un tiro cerca, la gente sale corriendo.
    this.crowd.scare(x, z, PANIC_RADIUS);
    const muzzleX = x + dir.x * MUZZLE;
    const muzzleZ = z + dir.z * MUZZLE;
    if (weapon.kind === 'cohete') {
      this.rockets.push({ x: muzzleX, z: muzzleZ, dirX: dir.x, dirZ: dir.z, traveled: 0 });
      this.weaponView.muzzle(muzzleX, muzzleZ, iso);
      return 'bazuca';
    }
    // La bala sale del jugador (así le pega también al que está pegado) y se dibuja desde la boca.
    const shot = rotate(dir.x, dir.z, (Math.random() - 0.5) * weapon.spread);
    const targets = this.targets(x, z, true);
    const target = targets[rayTarget(x, z, shot.x, shot.z, weapon.range, targets, this.rayOut)];
    const from = Math.min(MUZZLE, this.rayOut.along * 0.5);
    this.weaponView.shot(x + shot.x * from, z + shot.z * from, x + shot.x * this.rayOut.along, z + shot.z * this.rayOut.along, iso);
    if (target) this.complain(target, x, z);
    return arma === 'ak' ? 'rafaga' : 'disparo';
  }

  /**
   * Hacia dónde va el golpe o el tiro: al punto del mouse si hay uno (y el jugador se da
   * vuelta para ese lado); sin mouse, hacia donde mira, con una ayuda para las armas en el
   * celular: busca al más cercano dentro de un cono angosto.
   */
  private aimDirection(arma: Arma, aim: { x: number; z: number } | null, x: number, z: number) {
    const iso = this.engine.iso;
    const dir = this.punchDir;
    if (aim && Math.hypot(aim.x - x, aim.z - z) > 0.3) {
      dir.set(aim.x - x, 0, aim.z - z).normalize();
      iso.groundAxes(this.screenRight, this.screenUp);
      const across = dir.x * this.screenRight.x + dir.z * this.screenRight.z;
      const along = dir.x * this.screenUp.x + dir.z * this.screenUp.z;
      this.player.facing = Math.abs(across) >= Math.abs(along) ? (across > 0 ? 'right' : 'left') : along > 0 ? 'up' : 'down';
      return dir;
    }
    this.player.facingDirection(iso, dir);
    if (WEAPONS[arma].kind === 'cuerpo') return dir;
    let best = Infinity;
    let bestX = dir.x;
    let bestZ = dir.z;
    for (const person of this.crowd.people) {
      if (!person.active || person.down > 0) continue;
      const dx = person.sample.x - x;
      const dz = person.sample.z - z;
      const distance = Math.hypot(dx, dz);
      if (distance < 0.3 || distance > WEAPONS[arma].range || distance >= best) continue;
      if ((dx * dir.x + dz * dir.z) / distance < AIM_ASSIST) continue;
      best = distance;
      bestX = dx / distance;
      bestZ = dz / distance;
    }
    return dir.set(bestX, 0, bestZ);
  }

  /** Bajas y explosiones desde la última consulta (para la cuenta del HUD y el sonido). */
  consumeCombat() {
    const result = { bajas: this.bajasPendientes, explosiones: this.explosionesPendientes };
    this.bajasPendientes = 0;
    this.explosionesPendientes = 0;
    return result;
  }

  /**
   * A quién se le puede pegar o tirar desde (x, z). Con `lethal` los peatones caen y
   * desaparecen en humo; si no, quedan sentados. Tito y la gente quieta solo se sientan.
   */
  private targets(fromX: number, fromZ: number, lethal: boolean): Target[] {
    const targets: Target[] = [];
    for (const person of this.crowd.people) {
      if (!person.active || person.down > 0) continue;
      targets.push({
        x: person.sample.x,
        z: person.sample.z,
        hit: () => {
          if (!lethal) {
            this.crowd.knock(person, fromX, fromZ);
            return -1;
          }
          if (this.crowd.kill(person, fromX, fromZ)) this.bajasPendientes++;
          return null;
        },
      });
    }
    targets.push(...this.life.punchTargets());
    return targets;
  }

  /** Le pega al blanco y, si se queja, muestra su globo. */
  private complain(target: Target, fromX: number, fromZ: number) {
    const page = target.hit();
    if (page === null) return;
    this.punchView.show(target.x, target.z, page >= 0 ? page : reactionFor(this.punches++), fromX, fromZ, this.engine.iso);
  }

  /** Cohetes en vuelo, el arma en la mano y las nubes de humo de los que se fueron. */
  private updateCombat(deltaSeconds: number, iso: IsoCamera) {
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const rocket = this.rockets[i];
      if (!rocket) continue;
      let left = ROCKET_SPEED * deltaSeconds;
      let boom = false;
      while (left > 0 && !boom) {
        const step = Math.min(ROCKET_STEP, left);
        left -= step;
        rocket.x += rocket.dirX * step;
        rocket.z += rocket.dirZ * step;
        rocket.traveled += step;
        boom = rocket.traveled >= WEAPONS.bazuca.range || this.rocketHits(rocket.x, rocket.z);
      }
      if (!boom) continue;
      this.rockets.splice(i, 1);
      this.explode(rocket.x, rocket.z, iso);
    }
    this.weaponView.setRockets(this.rockets, iso);
    const { x, z } = this.player.position;
    this.weaponView.setHand(this.arma && this.player.striking ? this.arma : null, this.player.facing, x, z, iso);
    for (const poof of this.crowd.consumePoofs()) this.weaponView.poof(poof.x, poof.z, iso);
    this.weaponView.update(deltaSeconds, iso);
  }

  /** El cohete choca con una pared, un auto o alguien. */
  private rocketHits(x: number, z: number) {
    const probe = { minX: x - 0.2, maxX: x + 0.2, minZ: z - 0.2, maxZ: z + 0.2 };
    if (this.collision.overlaps(probe)) return true;
    for (const vehicle of this.traffic.vehicles) {
      const r = vehicle.rect;
      if (vehicle.active && x > r.minX && x < r.maxX && z > r.minZ && z < r.maxZ) return true;
    }
    return this.crowd.people.some((p) => p.active && p.down === 0 && Math.hypot(p.sample.x - x, p.sample.z - z) < ROCKET_HIT);
  }

  /** La bazuca: baja a la gente del radio, vuela los autos y sienta a Tito y a los quietos. */
  private explode(x: number, z: number, iso: IsoCamera) {
    this.weaponView.explode(x, z, iso);
    this.explosionesPendientes++;
    const targets = this.targets(x, z, true);
    for (const i of blastTargets(x, z, BLAST_RADIUS, targets)) {
      const target = targets[i];
      if (target) this.complain(target, x, z);
    }
    for (const vehicle of this.traffic.vehicles) {
      if (!vehicle.active) continue;
      const reach = BLAST_RADIUS + vehicle.length / 2;
      if (Math.hypot(vehicle.sample.x - x, vehicle.sample.z - z) > reach) continue;
      if (this.traffic.destroy(vehicle)) this.weaponView.explode(vehicle.sample.x, vehicle.sample.z, iso);
    }
    this.crowd.scare(x, z, PANIC_RADIUS);
  }

  transitAt(x: number, z: number) {
    return transitStopAt(x, z)?.id ?? null;
  }

  setCollectedStickers(ids: readonly string[]) {
    this.collectedStickers = new Set(ids);
    this.stickers.setCollected(this.collectedStickers);
  }

  consumeStickers() {
    const ids = this.pendingStickers;
    this.pendingStickers = [];
    return ids;
  }

  protected override obstacles() {
    return this.obstacleList;
  }

  private applyViewFacing(yawDeg: number) {
    this.ground.setFadeFacing(yawDeg);
    this.edgeFade.setYaw(yawDeg);
  }

  ambience() {
    return ambienceAt(this.player.position.x, this.player.position.z, this.nightAmount, this.rainAmount, this.traffic.density, this.crowd.density, this.ambienceLevels);
  }

  /** Lluvia: piso mojado, gotas, paraguas, viento, tránsito más lento y luz apagada. */
  setWeather(intensity: number) {
    if (Math.abs(intensity - this.rainAmount) < 1e-4) return;
    this.rainAmount = intensity;
    this.ground.setRain(intensity);
    this.rain.setAmount(intensity);
    this.crowdView.setRain(intensity);
    this.traffic.speedFactor = 1 - 0.35 * intensity;
    if (Math.abs(intensity - this.litRain) > 0.05 || intensity === 0 || intensity === 1) this.setTimeOfDay(this.lastHours);
  }

  setTimeOfDay(hours: number) {
    this.lastHours = hours;
    this.litRain = this.rainAmount;
    const day = daylightAt(hours, this.palette);
    const r = this.rainAmount;
    this.nightAmount = day.night;
    const light = this.settings.light;
    light.elevation = day.elevation;
    light.azimuth = day.azimuth;
    light.color = day.sunColor;
    // Nublado: el sol pierde fuerza y la niebla se vuelve celeste.
    light.intensity = day.intensity * (1 - 0.5 * r);
    light.fillIntensity = day.fillIntensity * (1 - 0.15 * r);
    light.fillSky = day.fillSky;
    light.fillGround = day.fillGround;
    this.settings.fog.color = r > 0 ? `#${new THREE.Color(day.fog).lerp(new THREE.Color(this.palette.sky), 0.35 * r).getHexString()}` : day.fog;
    this.applyLight();
    this.applyFog();
    this.windowGlow.setNight(day.night);
    this.landmarks.setNight(day.night);
    this.trafficView.setNight(day.night);
    this.streetLights.setNight(day.night);
    this.life.setNight(day.night);
    this.life.setHours(hours);
    // En modo liviano la calle tiene la mitad de todo.
    const share = this.liviano ? 0.5 : 1;
    this.traffic.density = trafficDensity(hours) * share;
    this.traffic.riderDensity = deliveryDensity(hours) * share;
    this.crowd.density = crowdDensity(hours) * share;
    this.busStops.density = crowdDensity(hours) * share;
    // De día pasan nubes; con lluvia tapan más.
    this.ground.setClouds(this.liviano ? 0 : (1 - day.night) * (0.65 + 0.35 * r));
    return day;
  }

  /** Modo rendimiento: sin sombras, nubes ni luz de faroles, con la mitad de la gente y los autos y menos gotas. */
  setLiviano(on: boolean) {
    if (on === this.liviano) return;
    this.liviano = on;
    this.engine.liviano = on;
    this.lighting.sun.castShadow = !on;
    this.invalidateMaterials();
    this.rain.setDensity(on ? 0.35 : 1);
    this.streetLights.setEnabled(!on);
    this.setTimeOfDay(this.lastHours);
  }

  dispose() {
    // Engine.dispose libera las texturas de los materiales; las del piso viven en uniforms.
    this.ground.dispose();
  }

  consumeStreetSounds() {
    return this.streetSounds.consume();
  }

  protected override onZoomChanged(zoom: number) {
    this.rain.setArea(Math.max(1, zoom));
  }

  protected override onSunChanged(azimuthDeg: number) {
    // applyLight también corre desde el panel de debug; en el constructor ya existe todo.
    this.landmarks?.setSunAzimuth(azimuthDeg);
    this.crowdView?.setSunAzimuth(azimuthDeg);
    this.busStopsView?.setSunAzimuth(azimuthDeg);
    this.life?.setSunAzimuth(azimuthDeg);
    this.planes?.setSunAzimuth(azimuthDeg);
  }
}
