import * as THREE from 'three';

/*
 * Corte de edificios al estilo Project Zomboid: cuando un edificio queda entre la
 * cámara y el jugador, sus paredes bajan hasta un zócalo y se ve lo que hay detrás
 * (y adentro). Reemplaza al círculo tramado alrededor del jugador. El corte baja y
 * sube en una fracción de segundo; cada píxel se descarta entero, así respeta la grilla.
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
/** Unidades por segundo que baja o sube el corte. */
const CUT_SPEED = 70;
/** Alturas del cuerpo desde las que se busca qué tapa al jugador, y corrimientos a los costados. */
const HEIGHTS = [0.5, 1.6, 2.9] as const;
const SIDES = [-0.5, 0, 0.5] as const;
const FAR = 400;
/**
 * Las paredes están justo sobre el borde de su caja: sin este margen, la comparación
 * estricta las dejaba afuera y el edificio "cortado" seguía tapando.
 */
const WALL_EPSILON = 0.05;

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
`;

const FRAGMENT_PARS = /* glsl */ `
uniform vec4 uCutBoxes[ ${MAX_CUTS} ];
uniform float uCutLevels[ ${MAX_CUTS} ];
uniform float uCutMargin;
varying vec3 vCutWorld;

void cutaway() {
  for ( int i = 0; i < ${MAX_CUTS}; i++ ) {
    vec4 b = uCutBoxes[ i ];
    if ( vCutWorld.y > uCutLevels[ i ]
      && vCutWorld.x > b.x - uCutMargin && vCutWorld.x < b.z + uCutMargin
      && vCutWorld.z > b.y - uCutMargin && vCutWorld.z < b.w + uCutMargin ) discard;
  }
}
`;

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
   * Inyecta el corte en los materiales del mesh. `margin` agranda la caja en el piso:
   * los carteles pegados a una fachada se cortan con su edificio. `doubleSide` deja ver
   * el interior de las paredes cortadas.
   */
  attach(mesh: THREE.Mesh, margin = WALL_EPSILON, doubleSide = false) {
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of materials) {
      if (doubleSide) material.side = THREE.DoubleSide;
      const previous = material.onBeforeCompile;
      material.onBeforeCompile = (shader, renderer) => {
        previous.call(material, shader, renderer);
        Object.assign(shader.uniforms, this.uniforms, { uCutMargin: { value: margin } });
        shader.vertexShader = VERTEX_PARS + shader.vertexShader.replace('#include <project_vertex>', VERTEX);
        shader.fragmentShader = FRAGMENT_PARS + shader.fragmentShader.replace('void main() {', 'void main() {\n\tcutaway();');
      };
      const key = material.customProgramCacheKey.bind(material);
      material.customProgramCacheKey = () => `${key()}|vice-aires-cutaway`;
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
      const step = CUT_SPEED * dt;
      current.level = current.level > target ? Math.max(target, current.level - step) : Math.min(target, current.level + step);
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
