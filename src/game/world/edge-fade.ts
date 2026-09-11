import * as THREE from 'three';

/*
 * Los bordes lejanos del mapa se desvanecen contra el cielo con una trama. Lejos es
 * lo que queda arriba en pantalla, y eso cambia al girar la cámara: cada borde tiene
 * un peso que se prende solo cuando mira hacia el fondo de la vista.
 */

export interface MapBounds {
  minX: number;
  minZ: number;
  maxX: number;
  maxZ: number;
}

/** Pesos (0 o 1) de los bordes minX, maxX, minZ, maxZ para un giro de cámara. */
export function fadeEdgeWeights(yawDeg: number): [number, number, number, number] {
  const yaw = (yawDeg * Math.PI) / 180;
  // Arriba en pantalla, proyectado en el piso: (-sin, -cos).
  const upX = -Math.sin(yaw);
  const upZ = -Math.cos(yaw);
  const on = (dot: number) => (dot > 0.3 ? 1 : 0);
  return [on(-upX), on(upX), on(-upZ), on(upZ)];
}

const VERTEX_DECLARATIONS = '#include <common>\nvarying vec2 vFadeWorld;';
const VERTEX_BODY = `#include <project_vertex>
vec4 fadeWorld = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
fadeWorld = instanceMatrix * fadeWorld;
#endif
vFadeWorld = (modelMatrix * fadeWorld).xz;`;

const FRAGMENT_CHUNK = /* glsl */ `
varying vec2 vFadeWorld;
uniform vec4 uFadeBounds;
uniform vec4 uFadeEdges;
uniform float uFadeWidth;

void edgeFade() {
  float edge = 1e4;
  if (uFadeEdges.x > 0.5) edge = min(edge, vFadeWorld.x - uFadeBounds.x);
  if (uFadeEdges.y > 0.5) edge = min(edge, uFadeBounds.z - vFadeWorld.x);
  if (uFadeEdges.z > 0.5) edge = min(edge, vFadeWorld.y - uFadeBounds.y);
  if (uFadeEdges.w > 0.5) edge = min(edge, uFadeBounds.w - vFadeWorld.y);
  if (edge >= uFadeWidth) return;
  vec2 a = mod(floor(gl_FragCoord.xy), 4.0);
  vec2 b = mod(a, 2.0);
  vec2 c = floor(a / 2.0);
  float threshold = (4.0 * mod(2.0 * b.x + 3.0 * b.y, 4.0) + mod(2.0 * c.x + 3.0 * c.y, 4.0) + 0.5) / 16.0;
  if (edge / uFadeWidth < threshold) discard;
}
`;

export class EdgeFade {
  private readonly uniforms: {
    uFadeBounds: { value: THREE.Vector4 };
    uFadeEdges: { value: THREE.Vector4 };
    uFadeWidth: { value: number };
  };

  constructor(bounds: MapBounds, width: number) {
    this.uniforms = {
      uFadeBounds: { value: new THREE.Vector4(bounds.minX, bounds.minZ, bounds.maxX, bounds.maxZ) },
      uFadeEdges: { value: new THREE.Vector4() },
      uFadeWidth: { value: width },
    };
  }

  attach(material: THREE.Material | THREE.Material[]) {
    for (const m of Array.isArray(material) ? material : [material]) this.inject(m);
  }

  setYaw(yawDeg: number) {
    this.uniforms.uFadeEdges.value.fromArray(fadeEdgeWeights(yawDeg));
  }

  private inject(material: THREE.Material) {
    const previous = material.onBeforeCompile;
    material.onBeforeCompile = (shader, renderer) => {
      previous.call(material, shader, renderer);
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader.replace('#include <common>', VERTEX_DECLARATIONS).replace('#include <project_vertex>', VERTEX_BODY);
      shader.fragmentShader = shader.fragmentShader.replace('void main() {', `${FRAGMENT_CHUNK}\nvoid main() {\n\tedgeFade();`);
    };
    const key = material.customProgramCacheKey.bind(material);
    material.customProgramCacheKey = () => `${key()}|vice-aires-edge-fade`;
    material.needsUpdate = true;
  }
}
