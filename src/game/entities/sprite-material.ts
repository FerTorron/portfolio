import * as THREE from 'three';
import type { Palette } from '@/game/core/palette';
import { PALETTE_SWAP_GLSL, shadeOf, type SwapColors } from './palette-swap';

export interface SpriteMaterial {
  material: THREE.MeshLambertMaterial;
  setSwapColors(colors: SwapColors): void;
  setDepthBias(bias: number): void;
  /** Punto (relativo al origen del sprite, en el mundo) donde se consulta la sombra. */
  shadowSampleOffset: THREE.Vector3;
}

/**
 * Material de los sprites de personajes. Sobre el Lambert estándar agrega:
 * 1. Reemplazo de colores índice (personajes editables).
 * 2. Sesgo de profundidad hacia la cámara: pegado a una pared, el plano no se mete
 *    adentro del muro. En ortográfica no cambia dónde se ve el sprite.
 * 3. Sombra consultada en un único punto: todo el personaje queda al sol o a la
 *    sombra, sin partirse al medio contra el borde de la sombra de un edificio.
 */
export function createSpriteMaterial(
  map: THREE.Texture,
  palette: Palette,
  swap: SwapColors,
  depthBias: number,
): SpriteMaterial {
  const uniforms = {
    uSwapSkin: { value: new THREE.Color() },
    uSwapSkinShade: { value: new THREE.Color() },
    uSwapShirt: { value: new THREE.Color() },
    uSwapShirtShade: { value: new THREE.Color() },
    uSwapHair: { value: new THREE.Color() },
    uSwapHairShade: { value: new THREE.Color() },
    uSwapPants: { value: new THREE.Color() },
    uSwapPantsShade: { value: new THREE.Color() },
    uSpriteDepthBias: { value: depthBias },
    uShadowSampleOffset: { value: new THREE.Vector3(0, 1, 0) },
  };

  const material = new THREE.MeshLambertMaterial({ map, alphaTest: 0.5 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader =
      'uniform float uSpriteDepthBias;\nuniform vec3 uShadowSampleOffset;\n' +
      shader.vertexShader
        .replace(
          '#include <project_vertex>',
          `#include <project_vertex>
          // En ortográfica w = 1 y la profundidad es lineal: esto adelanta el sprite
          // uSpriteDepthBias unidades hacia la cámara sin moverlo en pantalla.
          gl_Position.z += projectionMatrix[ 2 ][ 2 ] * uSpriteDepthBias;`,
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
          #ifdef USE_SHADOWMAP
            worldPosition = vec4( ( modelMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz + uShadowSampleOffset, 1.0 );
          #endif`,
        );
    shader.fragmentShader =
      PALETTE_SWAP_GLSL +
      shader.fragmentShader
        // El PCF rota sus muestras con ruido de pantalla: con un único punto de consulta,
        // en la penumbra cada píxel del sprite daría un valor distinto. Acá el ángulo es fijo.
        .replace('#include <shadowmap_pars_fragment>', SPRITE_SHADOWMAP_PARS)
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          diffuseColor.rgb = paletteSwap( diffuseColor.rgb );`,
        );
  };
  material.customProgramCacheKey = () => 'vice-aires-sprite';

  const setSwapColors = (colors: SwapColors) => {
    uniforms.uSwapSkin.value.set(colors.skin);
    uniforms.uSwapSkinShade.value.copy(shadeOf(colors.skin, palette));
    uniforms.uSwapShirt.value.set(colors.shirt);
    uniforms.uSwapShirtShade.value.copy(shadeOf(colors.shirt, palette));
    uniforms.uSwapHair.value.set(colors.hair);
    uniforms.uSwapHairShade.value.copy(shadeOf(colors.hair, palette));
    uniforms.uSwapPants.value.set(colors.pants);
    uniforms.uSwapPantsShade.value.copy(shadeOf(colors.pants, palette));
  };
  setSwapColors(swap);

  return {
    material,
    setSwapColors,
    setDepthBias: (bias: number) => {
      uniforms.uSpriteDepthBias.value = bias;
    },
    shadowSampleOffset: uniforms.uShadowSampleOffset.value,
  };
}

const SPRITE_SHADOWMAP_PARS = THREE.ShaderChunk.shadowmap_pars_fragment.replaceAll(
  'interleavedGradientNoise( gl_FragCoord.xy )',
  '0.0',
);
