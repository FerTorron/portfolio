import * as THREE from 'three';
import { PPU } from '@/game/core/camera';

/*
 * Corte de edificios al estilo Project Zomboid: cuando un edificio queda entre la
 * cámara y el jugador, sus paredes bajan hasta un zócalo y se ve lo que hay detrás
 * (y adentro). Reemplaza al círculo tramado alrededor del jugador. El corte baja y sube
 * rápido y frenando al final; cada píxel se descarta entero, así respeta la grilla.
 */

export interface CutawayBox {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  /** Altura de las paredes: lo que puede tapar al jugador. */
  body: number;
  /** Altura hasta la que hay algo del edificio (techo, tanques, carteles): lo que se corta. */
  top: number;
}

/**
 * Edificios cortados a la vez como máximo. Mirando en diagonal, varias filas de techos
 * pueden quedar delante del jugador: se cortan los más cercanos.
 */
const MAX_CUTS = 12;
/** Altura del zócalo que queda en pie. */
export const CUT_STUB = 0.9;
/** Segundos que el corte se mantiene después de dejar de tapar: no parpadea en los bordes. */
const LINGER = 0.3;
/**
 * Qué tan rápido llega el corte a su altura, por segundo (ease-out): en 0,1 s hizo el 89% y
 * en 0,15 s el 96%. Fer quiso animación pero corta: la lineal de antes tardaba casi un segundo
 * en los edificios altos.
 */
const CUT_EASE = 22;
/** Más cerca que esto del destino, llega de una. */
const CUT_SNAP = 0.05;
/** Alturas del cuerpo desde las que se busca qué tapa al jugador, y corrimientos a los costados. */
const HEIGHTS = [0.5, 1.6, 2.9] as const;
const SIDES = [-0.5, 0, 0.5] as const;
const FAR = 400;
/**
 * Las paredes están justo sobre el borde de su caja: sin este margen, la comparación
 * estricta las dejaba afuera y el edificio "cortado" seguía tapando.
 */
const WALL_EPSILON = 0.05;
/** Píxeles del canto oscuro arriba de la pared cortada. */
const CAP_PX = 3;
/**
 * Luz propia del interior (piso y paredes de adentro): la sombra del sol sale del edificio
 * entero, así que sin esto el cuarto cortado queda siempre en sombra, verdoso de día.
 */
export const INTERIOR_LIGHT = 0.35;

const VERTEX_PARS = /* glsl */ `
varying vec3 vCutWorld;
`;

const VERTEX = /* glsl */ `
#include <project_vertex>
vec4 cutWorld = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
  cutWorld = instanceMatrix * cutWorld;
#endif
vCutWorld = ( modelMatrix * cutWorld ).xyz;
#ifdef CUT_ANCHOR
  vCutWorld.xz = modelMatrix[ 3 ].xz;
#endif
`;

const FRAGMENT_PARS = /* glsl */ `
uniform vec4 uCutBoxes[ ${MAX_CUTS} ];
uniform float uCutLevels[ ${MAX_CUTS} ];
uniform float uCutMargin;
varying vec3 vCutWorld;

/** Altura del corte en este punto: la más baja de las cajas que lo contienen (1e5 si ninguna). */
float cutLevelHere() {
  float level = 1e5;
  for ( int i = 0; i < ${MAX_CUTS}; i++ ) {
    vec4 b = uCutBoxes[ i ];
    if ( vCutWorld.x > b.x - uCutMargin && vCutWorld.x < b.z + uCutMargin
      && vCutWorld.z > b.y - uCutMargin && vCutWorld.z < b.w + uCutMargin ) level = min( level, uCutLevels[ i ] );
  }
  return level;
}
`;

const FRAGMENT_MAIN = /* glsl */ `void main() {
	float cutLevel = cutLevelHere();
	if ( vCutWorld.y > cutLevel ) discard;`;

const INTERIOR_PARS = /* glsl */ `
uniform vec3 uCutWall;
uniform vec3 uCutStripe;
uniform vec3 uCutTrim;
uniform vec3 uCutCap;
`;

/**
 * Adentro de un edificio cortado: el canto de la pared en oscuro (las paredes no tienen
 * espesor, el canto lo simula) y la cara interior empapelada con zócalo y luz propia, en
 * vez de la fachada del revés. Sin brillo de ventanas.
 */
const INTERIOR = /* glsl */ `
if ( cutLevel < 1e4 ) {
  if ( vCutWorld.y > cutLevel - ${(CAP_PX / PPU).toFixed(4)} ) {
    diffuseColor.rgb = uCutCap;
    totalEmissiveRadiance = vec3( 0.0 );
  } else if ( !gl_FrontFacing ) {
    vec2 texel = floor( vec2( vCutWorld.x + vCutWorld.z, vCutWorld.y ) * ${PPU.toFixed(1)} );
    diffuseColor.rgb = texel.y < 3.0 ? uCutTrim : ( mod( texel.x, 8.0 ) < 1.0 ? uCutStripe : uCutWall );
    totalEmissiveRadiance = diffuseColor.rgb * ${INTERIOR_LIGHT.toFixed(2)};
  }
}
#include <lights_lambert_fragment>`;

/** Colores del interior de un edificio cortado. */
export interface CutawayInterior {
  wall: string;
  stripe: string;
  trim: string;
  cap: string;
}

/**
 * Rayo contra las paredes de un edificio (método de las placas). Devuelve la distancia
 * a la que entra, o -1 si no lo toca.
 */
export function rayHitsBox(origin: THREE.Vector3, direction: THREE.Vector3, box: CutawayBox) {
  let tMin = 0;
  let tMax = FAR;
  for (const [o, d, lo, hi] of [
    [origin.x, direction.x, box.x0, box.x1],
    [origin.y, direction.y, 0, box.body],
    [origin.z, direction.z, box.z0, box.z1],
  ] as const) {
    if (Math.abs(d) < 1e-9) {
      if (o < lo || o > hi) return -1;
      continue;
    }
    let t0 = (lo - o) / d;
    let t1 = (hi - o) / d;
    if (t0 > t1) [t0, t1] = [t1, t0];
    tMin = Math.max(tMin, t0);
    tMax = Math.min(tMax, t1);
    if (tMin > tMax) return -1;
  }
  return tMin;
}

interface CutState {
  level: number;
  linger: number;
  /** Distancia desde el jugador: con muchos, se cortan los más cercanos. */
  distance: number;
}

export class Cutaway {
  enabled = true;
  private readonly state = new Map<number, CutState>();
  private readonly uniforms = {
    uCutBoxes: { value: Array.from({ length: MAX_CUTS }, () => new THREE.Vector4()) },
    uCutLevels: { value: Array.from({ length: MAX_CUTS }, () => 1e5) },
  };
  private readonly toCamera = new THREE.Vector3();
  private readonly origin = new THREE.Vector3();
  private readonly occluding = new Map<number, number>();
  private readonly ordered: [number, CutState][] = [];

  constructor(private readonly boxes: readonly CutawayBox[]) {}

  /**
   * Inyecta el corte en los materiales del mesh. `margin` agranda la caja en el piso.
   * `anchored`: el mesh entero se corta según su origen (carteles y lo que está pegado a
   * un edificio), así un cartel ancho no queda partido por el edificio de al lado. Con
   * `interior` (solo materiales Lambert) se ven las dos caras de las paredes y el lado de
   * adentro se pinta como un cuarto.
   */
  attach(mesh: THREE.Mesh, { margin = WALL_EPSILON, anchored = false, interior }: { margin?: number; anchored?: boolean; interior?: CutawayInterior } = {}) {
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of materials) {
      if (interior) material.side = THREE.DoubleSide;
      const colors = interior && {
        uCutWall: { value: new THREE.Color(interior.wall) },
        uCutStripe: { value: new THREE.Color(interior.stripe) },
        uCutTrim: { value: new THREE.Color(interior.trim) },
        uCutCap: { value: new THREE.Color(interior.cap) },
      };
      const previous = material.onBeforeCompile;
      material.onBeforeCompile = (shader, renderer) => {
        previous.call(material, shader, renderer);
        Object.assign(shader.uniforms, this.uniforms, { uCutMargin: { value: margin } }, colors);
        shader.vertexShader = (anchored ? '#define CUT_ANCHOR\n' : '') + VERTEX_PARS + shader.vertexShader.replace('#include <project_vertex>', VERTEX);
        let fragment = FRAGMENT_PARS + shader.fragmentShader.replace('void main() {', FRAGMENT_MAIN);
        if (colors) fragment = INTERIOR_PARS + fragment.replace('#include <lights_lambert_fragment>', INTERIOR);
        shader.fragmentShader = fragment;
      };
      const key = material.customProgramCacheKey.bind(material);
      material.customProgramCacheKey = () => `${key()}|vice-aires-cutaway${interior ? '-interior' : ''}${anchored ? '-anchor' : ''}`;
      material.needsUpdate = true;
    }
  }

  /** Qué edificios tapan al jugador (sus pies, ya redondeados a la grilla) y cuánto están cortados. */
  update(deltaSeconds: number, feet: THREE.Vector3, camera: THREE.Camera, screenRight: THREE.Vector3) {
    const dt = Math.min(Math.max(deltaSeconds, 0), 0.1);
    camera.getWorldDirection(this.toCamera).negate();
    this.occluding.clear();
    if (this.enabled) {
      for (const height of HEIGHTS) {
        for (const side of SIDES) {
          this.origin.copy(feet).addScaledVector(screenRight, side);
          this.origin.y += height;
          this.boxes.forEach((box, i) => {
            const t = rayHitsBox(this.origin, this.toCamera, box);
            if (t >= 0) this.occluding.set(i, Math.min(t, this.occluding.get(i) ?? Infinity));
          });
        }
      }
    }
    for (const [i, distance] of this.occluding) {
      const box = this.boxes[i];
      if (!box) continue;
      const current = this.state.get(i) ?? { level: box.top, linger: 0, distance };
      current.linger = LINGER;
      current.distance = distance;
      this.state.set(i, current);
    }
    for (const [i, current] of this.state) {
      const box = this.boxes[i];
      if (!box) continue;
      if (!this.occluding.has(i)) current.linger -= dt;
      const target = current.linger > 0 ? CUT_STUB : box.top;
      current.level += (target - current.level) * (1 - Math.exp(-CUT_EASE * dt));
      if (Math.abs(target - current.level) < CUT_SNAP) current.level = target;
      if (current.linger <= 0 && current.level >= box.top) this.state.delete(i);
    }

    this.ordered.length = 0;
    for (const entry of this.state) this.ordered.push(entry);
    if (this.ordered.length > MAX_CUTS) this.ordered.sort((a, b) => a[1].distance - b[1].distance);
    let k = 0;
    for (const [i, current] of this.ordered) {
      const box = this.boxes[i];
      const slot = this.uniforms.uCutBoxes.value[k];
      if (!box || !slot || k >= MAX_CUTS) break;
      slot.set(box.x0, box.z0, box.x1, box.z1);
      this.uniforms.uCutLevels.value[k] = current.level;
      k++;
    }
    for (; k < MAX_CUTS; k++) this.uniforms.uCutLevels.value[k] = 1e5;
  }

  /** Altura del corte de un edificio (su techo si no está cortado). Para tests y debug. */
  levelOf(index: number) {
    return this.state.get(index)?.level ?? this.boxes[index]?.top ?? 0;
  }
}
