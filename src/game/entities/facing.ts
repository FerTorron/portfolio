import * as THREE from 'three';

/*
 * Sprites 2D en el mundo 3D: un plano vertical que mira a la cámara proyecta una
 * sombra casi nula con el sol de costado. Este material de profundidad gira el plano
 * hacia el sol solo durante la pasada de sombra. Requiere `shadowSide = DoubleSide`
 * en el material principal (three usa las caras traseras por defecto).
 */
export function createSunFacingDepthMaterial(yawDelta: { value: number }) {
  const material = new THREE.MeshDepthMaterial();
  material.onBeforeCompile = (shader) => {
    shader.uniforms['uShadowYawDelta'] = yawDelta;
    shader.vertexShader =
      'uniform float uShadowYawDelta;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float shadowCos = cos( uShadowYawDelta );
        float shadowSin = sin( uShadowYawDelta );
        transformed = vec3(
          shadowCos * transformed.x + shadowSin * transformed.z,
          transformed.y,
          -shadowSin * transformed.x + shadowCos * transformed.z
        );`,
      );
  };
  material.customProgramCacheKey = () => 'vice-aires-sun-facing-depth';
  return material;
}

/** Giro que hace que la normal (0, 0, 1) de un plano apunte hacia el sol. */
export function sunFacingYaw(azimuthDeg: number) {
  const az = (azimuthDeg * Math.PI) / 180;
  return Math.atan2(Math.cos(az), Math.sin(az));
}
