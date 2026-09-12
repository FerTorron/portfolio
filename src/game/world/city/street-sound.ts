import type { StreetSound, StreetSoundKind } from '../scene';
import { seeded, type VehicleKind } from './layout';

/*
 * Sonidos de la calle alrededor del jugador: el motor de cada vehículo que pasa cerca,
 * la bocina de quien queda frenado por alguien y algún bocinazo suelto, más seguido
 * cuanto más tránsito hay. Volumen por distancia y paneo según el lado de la pantalla.
 * Lógica pura, testeada en street-sound.test.ts.
 */

/** Un vehículo más cerca que esto suena al pasar: desde la vereda alcanza los tres carriles de esa mano. */
const PASS_RADIUS = 13;
/** Tiene que alejarse hasta acá para volver a sonar. */
const PASS_RESET = 17;
/** Parado o casi, no suena. */
const MIN_PASS_SPEED = 3;
/** Separación mínima entre dos pasadas: en hilera no se pisan. */
const PASS_GAP = 0.18;
/** A esta distancia a un costado de la pantalla el paneo es máximo. */
const PAN_WIDTH = 9;
/** Hasta dónde se oye la bocina de alguien frenado por un peatón. */
const HONK_REACH = 40;
const HONK_COOLDOWN = 2.5;
/** Bocinazos sueltos: de un vehículo a esta distancia, cada tanto. */
const AMBIENT_HONK_REACH = 35;
const AMBIENT_HONK_MIN = 10;
const AMBIENT_HONK_SPREAD = 20;

export interface SoundVehicle {
  readonly kind: VehicleKind;
  readonly speed: number;
  readonly active: boolean;
  readonly sample: { readonly x: number; readonly z: number; readonly dirX: number; readonly dirZ: number };
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export class StreetSounds {
  private readonly near: boolean[] = [];
  private readonly candidates: number[] = [];
  private pending: StreetSound[] = [];
  private spare: StreetSound[] = [];
  private passCooldown = 0;
  private honkCooldown = 0;
  private ambientHonkIn: number;
  private readonly random: () => number;

  constructor(seed = 23) {
    this.random = seeded(seed);
    this.ambientHonkIn = this.nextAmbientHonk(1);
  }

  /** `right`: la derecha de la pantalla proyectada en el piso. */
  update(
    deltaSeconds: number,
    vehicles: readonly SoundVehicle[],
    honkers: readonly SoundVehicle[],
    density: number,
    x: number,
    z: number,
    right: { readonly x: number; readonly z: number },
  ) {
    const dt = clamp(deltaSeconds, 0, 0.1);
    this.passCooldown = Math.max(0, this.passCooldown - dt);
    this.honkCooldown = Math.max(0, this.honkCooldown - dt);
    const panAt = (dx: number, dz: number) => clamp((dx * right.x + dz * right.z) / PAN_WIDTH, -1, 1) * 0.8;
    const pan = (v: SoundVehicle) => panAt(v.sample.x - x, v.sample.z - z);
    const distance = (v: SoundVehicle) => Math.hypot(v.sample.x - x, v.sample.z - z);

    vehicles.forEach((vehicle, i) => {
      if (!vehicle.active) {
        this.near[i] = false;
        return;
      }
      const d = distance(vehicle);
      if (this.near[i]) {
        if (d > PASS_RESET) this.near[i] = false;
        return;
      }
      if (d >= PASS_RADIUS || vehicle.speed < MIN_PASS_SPEED || this.passCooldown > 0) return;
      // Suena al entrar al radio, pero fuerte según lo cerca que va a pasar y del lado por
      // el que pasa: el punto de su recorrido más cercano al jugador.
      const { dirX, dirZ } = vehicle.sample;
      const dx = vehicle.sample.x - x;
      const dz = vehicle.sample.z - z;
      const toClosest = Math.max(0, -(dx * dirX + dz * dirZ));
      const closestX = dx + dirX * toClosest;
      const closestZ = dz + dirZ * toClosest;
      this.near[i] = true;
      this.passCooldown = PASS_GAP;
      const volume = (1 - Math.min(1, Math.hypot(closestX, closestZ) / PASS_RADIUS)) ** 0.7 * Math.min(1, vehicle.speed / 8);
      // La bici no hace ruido de motor: toca el timbre al pasar.
      const kind: StreetSoundKind = vehicle.kind === 'colectivo' ? 'colectivo' : vehicle.kind === 'moto' ? 'moto' : vehicle.kind === 'bici' ? 'timbreBici' : 'auto';
      this.emit(kind, volume, panAt(closestX, closestZ));
    });

    for (const vehicle of honkers) {
      if (this.honkCooldown > 0) break;
      if (vehicle.kind === 'bici') continue;
      const volume = 1 - distance(vehicle) / HONK_REACH;
      if (volume <= 0.05) continue;
      this.emit(vehicle.kind === 'colectivo' ? 'bocinaColectivo' : 'bocina', volume, pan(vehicle));
      this.honkCooldown = HONK_COOLDOWN;
    }

    this.ambientHonkIn -= dt;
    if (this.ambientHonkIn <= 0) {
      this.ambientHonkIn = this.nextAmbientHonk(density);
      this.candidates.length = 0;
      vehicles.forEach((vehicle, i) => {
        if (vehicle.active && vehicle.kind !== 'bici' && distance(vehicle) < AMBIENT_HONK_REACH) this.candidates.push(i);
      });
      const pick = vehicles[this.candidates[Math.floor(this.random() * this.candidates.length)] ?? -1];
      if (pick && this.honkCooldown === 0) {
        const kind: StreetSoundKind = pick.kind === 'colectivo' ? 'bocinaColectivo' : this.random() < 0.45 ? 'bocinaDoble' : 'bocina';
        this.emit(kind, 0.25 + 0.55 * (1 - distance(pick) / AMBIENT_HONK_REACH), pan(pick));
        this.honkCooldown = 1;
      }
    }
  }

  /** Un sonido puntual en un lugar de la ciudad: volumen por distancia (hasta `reach`) y paneo. */
  emitNear(kind: StreetSoundKind, sourceX: number, sourceZ: number, x: number, z: number, right: { readonly x: number; readonly z: number }, reach: number, loudness = 1) {
    const volume = (1 - Math.hypot(sourceX - x, sourceZ - z) / reach) * loudness;
    if (volume <= 0.05) return;
    this.emit(kind, volume, clamp(((sourceX - x) * right.x + (sourceZ - z) * right.z) / PAN_WIDTH, -1, 1) * 0.8);
  }

  /** Lo que sonó desde la última consulta. El arreglo vale hasta la próxima. */
  consume(): readonly StreetSound[] {
    const events = this.pending;
    this.pending = this.spare;
    this.pending.length = 0;
    this.spare = events;
    return events;
  }

  /** Con menos tránsito, los bocinazos sueltos se espacian. */
  private nextAmbientHonk(density: number) {
    return (AMBIENT_HONK_MIN + this.random() * AMBIENT_HONK_SPREAD) / Math.max(0.15, density);
  }

  private emit(kind: StreetSoundKind, volume: number, pan: number) {
    this.pending.push({ kind, volume: clamp(volume, 0, 1), pan });
  }
}
