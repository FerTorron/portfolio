import * as THREE from 'three';
import { CAMERA_PITCH, PPU } from '@/game/core/camera';
import type { Palette } from '@/game/core/palette';
import { canvasTexture } from '@/game/core/texture';
import type { SwapColors } from './palette-swap';
import { createSpriteMaterial, type SpriteMaterial } from './sprite-material';

const DEG = Math.PI / 180;

export interface CharacterSpriteOptions {
  sheet: HTMLCanvasElement;
  columns: number;
  rows: number;
  frameWidth: number;
  frameHeight: number;
  palette: Palette;
  swap: SwapColors;
  depthBias: number;
}

/**
 * Personaje 2D en un plano vertical que mira a la cámara.
 * - El plano se estira 1/cos(35°) para que, visto desde la cámara, mida
 *   exactamente frameHeight píxeles: un píxel del sprite = un píxel interno.
 * - Proyecta sombra con un material de profundidad propio que, solo en la pasada
 *   de sombra, gira el plano para enfrentar al sol. Si no, con el sol de costado
 *   la sombra sería una línea.
 */
export class CharacterSprite {
  readonly object: THREE.Mesh;

  private readonly texture: THREE.CanvasTexture;
  private readonly spriteMaterial: SpriteMaterial;
  private readonly depthMaterial: THREE.MeshDepthMaterial;
  private readonly shadowYawDelta = { value: 0 };
  private readonly columns: number;
  private readonly rows: number;
  private cameraYaw = 0;
  private sunYaw = 0;

  constructor(options: CharacterSpriteOptions) {
    this.columns = options.columns;
    this.rows = options.rows;
    this.texture = canvasTexture(options.sheet, [1 / options.columns, 1 / options.rows]);

    const width = options.frameWidth / PPU;
    const height = options.frameHeight / PPU / Math.cos(CAMERA_PITCH * DEG);
    const geometry = new THREE.PlaneGeometry(width, height).translate(0, height / 2, 0);
    // Normales hacia arriba: el personaje se ilumina como el piso que pisa.
    const normal = geometry.getAttribute('normal');
    for (let i = 0; i < normal.count; i++) normal.setXYZ(i, 0, 1, 0);

    this.spriteMaterial = createSpriteMaterial(this.texture, options.palette, options.swap, options.depthBias);
    // three usa shadowSide para la pasada de sombra y, sin definirlo, dibuja solo las
    // caras traseras: el plano girado hacia el sol no proyectaría nada.
    this.spriteMaterial.material.shadowSide = THREE.DoubleSide;

    this.depthMaterial = new THREE.MeshDepthMaterial();
    this.depthMaterial.onBeforeCompile = (shader) => {
      shader.uniforms['uShadowYawDelta'] = this.shadowYawDelta;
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
    this.depthMaterial.customProgramCacheKey = () => 'vice-aires-sprite-depth';

    this.object = new THREE.Mesh(geometry, this.spriteMaterial.material);
    this.object.castShadow = true;
    this.object.receiveShadow = true;
    this.object.customDepthMaterial = this.depthMaterial;
    this.setFrame(0, 0);
  }

  /** Columna y fila del spritesheet (fila 0 arriba). */
  setFrame(column: number, row: number) {
    this.texture.offset.set(column / this.columns, 1 - (row + 1) / this.rows);
  }

  setCameraYaw(yawDeg: number) {
    this.cameraYaw = yawDeg * DEG;
    this.object.rotation.y = this.cameraYaw;
    this.updateShadowYaw();
  }

  /** Azimut del sol en grados (0 = +X), el mismo que usa Lighting. */
  setSunAzimuth(azimuthDeg: number) {
    const az = azimuthDeg * DEG;
    // Giro que hace que la normal del plano (0, 0, 1) apunte hacia el sol.
    this.sunYaw = Math.atan2(Math.cos(az), Math.sin(az));
    // La sombra se consulta un poco hacia el sol y a media altura, fuera de la propia sombra.
    this.spriteMaterial.shadowSampleOffset.set(Math.cos(az) * 0.35, 1, Math.sin(az) * 0.35);
    this.updateShadowYaw();
  }

  setSwapColors(colors: SwapColors) {
    this.spriteMaterial.setSwapColors(colors);
  }

  /** Unidades que se adelanta hacia la cámara, solo en profundidad. */
  setDepthBias(bias: number) {
    this.spriteMaterial.setDepthBias(bias);
  }

  dispose() {
    this.object.geometry.dispose();
    this.spriteMaterial.material.dispose();
    this.depthMaterial.dispose();
    this.texture.dispose();
  }

  private updateShadowYaw() {
    this.shadowYawDelta.value = this.sunYaw - this.cameraYaw;
  }
}
