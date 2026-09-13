import * as THREE from 'three';
import type { Palette } from '@/game/core/palette';
import type { Vehicle } from './traffic';

/*
 * La luz de los faroles y de los faros sobre lo que está en la calle: personajes, autos,
 * mobiliario y la parte baja de las fachadas. No son luces de three (serían decenas, y el
 * juego tiene solo el sol y el relleno): cada material suma en su shader la luz de los
 * faroles y faros más cercanos a la cámara, en escalones como el pixel art. El piso ya
 * tiene sus círculos y haces tramados. Niveles y cercanía, testeados en street-lights.test.ts.
 */

/** Faroles y faros que se miran a la vez: alcanza para la vista más alejada. */
export const MAX_LAMPS = 24;
export const MAX_BEAMS = 12;
/** Hasta dónde llega la luz de un farol (su círculo en el piso mide 2 u de radio). */
export const LAMP_RADIUS = 3.2;
/** La lámpara cuelga del brazo del poste, 1,3 u hacia -z, igual que su círculo en el piso. */
export const LAMP_OFFSET_Z = -1.3;
/** Haz de los faros: sale de la trompa, se abre y se apaga con la distancia (como el del piso). */
export const BEAM = { length: 7, nearHalf: 1.3, farHalf: 2 } as const;
/** Escalones de luz: pixel art, no degradé. */
export const LIGHT_STEPS = 3;
/** Faros más lejos que esto de la cámara no se ven. */
const BEAM_REACH = 45;
/** Cuánto suma la luz al color de lo iluminado en el escalón más alto. */
const STRENGTH = 1.1;

export interface BeamSource {
  x: number;
  z: number;
  dirX: number;
  dirZ: number;
}

/** Luz de un farol en un punto: 1 debajo de la lámpara, 0 desde su radio. */
export function lampLevel(lampX: number, lampZ: number, x: number, z: number) {
  return Math.max(0, 1 - Math.hypot(x - lampX, z - lampZ) / LAMP_RADIUS);
}

/** Luz de un faro en un punto: más fuerte junto a la trompa y en el medio del haz. */
export function beamLevel(beam: BeamSource, x: number, z: number) {
  const rx = x - beam.x;
  const rz = z - beam.z;
  const along = rx * beam.dirX + rz * beam.dirZ;
  if (along < 0 || along > BEAM.length) return 0;
  const t = along / BEAM.length;
  const halfWidth = BEAM.nearHalf + (BEAM.farHalf - BEAM.nearHalf) * t;
  const across = Math.abs(rx * beam.dirZ - rz * beam.dirX);
  if (across > halfWidth) return 0;
  return (1 - t) * (1 - (0.5 * across) / halfWidth);
}

/** El escalón de luz de un nivel (0 a 1). */
export const lightStep = (level: number) => Math.floor(Math.min(1, Math.max(0, level)) * LIGHT_STEPS + 0.5) / LIGHT_STEPS;

/** Índices de los `count` puntos más cercanos a (x, z), del más cercano al más lejano. */
export function nearestIndices(xs: readonly number[], zs: readonly number[], x: number, z: number, count: number, maxDistance = Infinity): number[] {
  const order: number[] = [];
  const distances: number[] = [];
  const max = maxDistance * maxDistance;
  for (let i = 0; i < xs.length; i++) {
    const d = ((xs[i] ?? 0) - x) ** 2 + ((zs[i] ?? 0) - z) ** 2;
    if (d > max) continue;
    let at = order.length;
    while (at > 0 && (distances[at - 1] ?? 0) > d) at--;
    if (at >= count) continue;
    order.splice(at, 0, i);
    distances.splice(at, 0, d);
    if (order.length > count) {
      order.pop();
      distances.pop();
    }
  }
  return order;
}

/** De dónde se toma la posición que decide cuánta luz recibe. */
export type LightReceiver =
  /** Un solo punto, el origen (los pies de un sprite, el centro de un auto): todo el objeto recibe lo mismo. */
  | 'origen'
  /** Cada píxel según dónde está: una pared se ilumina en círculos alrededor del farol. */
  | 'superficie';

const vertexBody = (receiver: LightReceiver) => `#include <project_vertex>
vec4 streetPos = ${receiver === 'origen' ? 'vec4( 0.0, 0.0, 0.0, 1.0 )' : 'vec4( transformed, 1.0 )'};
#ifdef USE_INSTANCING
streetPos = instanceMatrix * streetPos;
#endif
vStreetPos = ( modelMatrix * streetPos ).xyz;`;

const f = (n: number) => n.toFixed(4);

const FRAGMENT_PARS = /* glsl */ `#include <common>
varying vec3 vStreetPos;
uniform float uStreetNight;
uniform vec3 uStreetColor;
uniform vec3 uStreetLamps[ ${MAX_LAMPS} ];
uniform vec4 uStreetBeams[ ${MAX_BEAMS} ];

// Espejo de lampLevel, beamLevel y lightStep (street-lights.ts).
float streetLightLevel() {
  if ( uStreetNight <= 0.0 ) return 0.0;
  vec3 p = vStreetPos;
  float lamp = 0.0;
  for ( int i = 0; i < ${MAX_LAMPS}; i++ ) {
    vec3 l = uStreetLamps[ i ];
    if ( l.z < 0.5 ) continue;
    lamp = max( lamp, 1.0 - length( p.xz - l.xy ) / ${f(LAMP_RADIUS)} );
  }
  // La lámpara está a 8,6 u: arriba de eso las paredes ya no reciben.
  lamp *= clamp( 1.0 - p.y / 9.0, 0.0, 1.0 );
  float beam = 0.0;
  for ( int i = 0; i < ${MAX_BEAMS}; i++ ) {
    vec4 b = uStreetBeams[ i ];
    if ( dot( b.zw, b.zw ) < 0.5 ) continue;
    vec2 r = p.xz - b.xy;
    float along = dot( r, b.zw );
    if ( along < 0.0 || along > ${f(BEAM.length)} ) continue;
    float t = along / ${f(BEAM.length)};
    float halfWidth = ${f(BEAM.nearHalf)} + ${f(BEAM.farHalf - BEAM.nearHalf)} * t;
    float across = abs( r.x * b.w - r.y * b.z );
    if ( across > halfWidth ) continue;
    beam = max( beam, ( 1.0 - t ) * ( 1.0 - 0.5 * across / halfWidth ) );
  }
  // Los faros van bajos: iluminan piernas, autos y zócalos, no pisos altos.
  beam *= clamp( 1.0 - p.y / 2.0, 0.0, 1.0 );
  float level = clamp( max( lamp, beam ), 0.0, 1.0 );
  return floor( level * ${f(LIGHT_STEPS)} + 0.5 ) / ${f(LIGHT_STEPS)} * uStreetNight;
}`;

const FRAGMENT_APPLY = `outgoingLight += diffuseColor.rgb * uStreetColor * streetLightLevel();
#include <opaque_fragment>`;

export class StreetLights {
  private readonly uniforms = {
    uStreetNight: { value: 0 },
    uStreetColor: { value: new THREE.Color() },
    uStreetLamps: { value: Array.from({ length: MAX_LAMPS }, () => new THREE.Vector3()) },
    uStreetBeams: { value: Array.from({ length: MAX_BEAMS }, () => new THREE.Vector4()) },
  };
  private readonly lampXs: number[];
  private readonly lampZs: number[];
  private readonly attached = new WeakSet<THREE.Material>();
  private lampFocusX = Number.NaN;
  private lampFocusZ = Number.NaN;
  private night = 0;
  /** En modo rendimiento no ilumina: los círculos del piso siguen. */
  private enabled = true;

  constructor(p: Palette, lamps: readonly (readonly [number, number])[]) {
    this.lampXs = lamps.map(([x]) => x);
    this.lampZs = lamps.map(([, z]) => z + LAMP_OFFSET_Z);
    this.uniforms.uStreetColor.value.set(p.amber).lerp(new THREE.Color(p.cream), 0.35).multiplyScalar(STRENGTH);
  }

  /** Suma la luz de la calle al shader de un material Lambert (una sola vez por material). */
  attach(material: THREE.Material, receiver: LightReceiver) {
    if (this.attached.has(material)) return;
    this.attached.add(material);
    const previous = material.onBeforeCompile;
    material.onBeforeCompile = (shader, renderer) => {
      previous.call(material, shader, renderer);
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vStreetPos;')
        .replace('#include <project_vertex>', vertexBody(receiver));
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', FRAGMENT_PARS).replace('#include <opaque_fragment>', FRAGMENT_APPLY);
    };
    const key = material.customProgramCacheKey.bind(material);
    material.customProgramCacheKey = () => `${key()}|vice-aires-street-light-${receiver}`;
    material.needsUpdate = true;
  }

  /** 0 de día, 1 de noche: la misma cuenta con la que se prenden los faroles y los faros. */
  setNight(amount: number) {
    this.night = amount;
    this.applyNight();
  }

  setEnabled(enabled: boolean) {
    this.enabled = enabled;
    this.applyNight();
  }

  private applyNight() {
    this.uniforms.uStreetNight.value = this.enabled && this.night > 0.05 ? this.night : 0;
  }

  /** Elige los faroles y faros más cercanos a la cámara. */
  update(focusX: number, focusZ: number, vehicles: readonly Vehicle[]) {
    if (this.uniforms.uStreetNight.value === 0) {
      this.lampFocusX = Number.NaN;
      return;
    }
    // Los faroles no se mueven: se eligen de nuevo recién cuando la cámara se corrió.
    if (!(Math.abs(focusX - this.lampFocusX) < 2 && Math.abs(focusZ - this.lampFocusZ) < 2)) {
      this.lampFocusX = focusX;
      this.lampFocusZ = focusZ;
      const near = nearestIndices(this.lampXs, this.lampZs, focusX, focusZ, MAX_LAMPS);
      this.uniforms.uStreetLamps.value.forEach((lamp, i) => {
        const index = near[i];
        if (index === undefined) lamp.set(0, 0, 0);
        else lamp.set(this.lampXs[index] ?? 0, this.lampZs[index] ?? 0, 1);
      });
    }

    // Faros: de la trompa de los que circulan (la bici no tiene).
    const xs: number[] = [];
    const zs: number[] = [];
    const dirs: number[] = [];
    for (const vehicle of vehicles) {
      if (!vehicle.active || vehicle.kind === 'bici') continue;
      const { x, z, dirX, dirZ } = vehicle.sample;
      xs.push(x + (dirX * vehicle.length) / 2);
      zs.push(z + (dirZ * vehicle.length) / 2);
      dirs.push(dirX, dirZ);
    }
    const near = nearestIndices(xs, zs, focusX, focusZ, MAX_BEAMS, BEAM_REACH);
    this.uniforms.uStreetBeams.value.forEach((beam, i) => {
      const index = near[i];
      if (index === undefined) beam.set(0, 0, 0, 0);
      else beam.set(xs[index] ?? 0, zs[index] ?? 0, dirs[index * 2] ?? 0, dirs[index * 2 + 1] ?? 0);
    });
  }
}
