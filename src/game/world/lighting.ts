import * as THREE from 'three';
import { SHADOW_MAP_SIZE } from '@/game/core/engine';

const DEG = Math.PI / 180;

export interface SunSettings {
  /** Grados sobre el horizonte. Bajo = sombras largas. */
  elevation: number;
  /** Grados en el plano XZ, 0 = +X. */
  azimuth: number;
  intensity: number;
  color: string;
}

export interface FillSettings {
  intensity: number;
  skyColor: string;
  groundColor: string;
}

/**
 * Las únicas dos luces del juego: un sol rasante con sombras y una hemisférica
 * que tiñe las sombras para que no queden negras.
 */
export class Lighting {
  readonly sun = new THREE.DirectionalLight();
  readonly fill = new THREE.HemisphereLight();

  constructor(scene: THREE.Scene, shadowExtent: number) {
    const sun = this.sun;
    sun.name = 'sol';
    sun.castShadow = true;
    sun.shadow.mapSize.set(SHADOW_MAP_SIZE, SHADOW_MAP_SIZE);
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.02;

    const cam = sun.shadow.camera;
    cam.left = -shadowExtent;
    cam.right = shadowExtent;
    cam.top = shadowExtent;
    cam.bottom = -shadowExtent;
    cam.near = 20;
    cam.far = 220;
    cam.updateProjectionMatrix();

    this.fill.name = 'relleno';
    scene.add(sun, sun.target, this.fill);
  }

  setSun({ elevation, azimuth, intensity, color }: SunSettings) {
    const el = elevation * DEG;
    const az = azimuth * DEG;
    this.sun.position
      .set(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az))
      .multiplyScalar(120)
      .add(this.sun.target.position);
    this.sun.intensity = intensity;
    this.sun.color.set(color);
  }

  setFill({ intensity, skyColor, groundColor }: FillSettings) {
    this.fill.intensity = intensity;
    this.fill.color.set(skyColor);
    this.fill.groundColor.set(groundColor);
  }
}
