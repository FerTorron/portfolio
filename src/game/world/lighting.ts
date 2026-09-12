import * as THREE from 'three';
import { SHADOW_MAP_SIZE } from '@/game/core/engine';

const DEG = Math.PI / 180;
const SUN_DISTANCE = 150;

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

  private readonly toSun = new THREE.Vector3(0, 1, 0);
  private readonly lightRight = new THREE.Vector3();
  private readonly lightUp = new THREE.Vector3();
  private readonly anchor = new THREE.Vector3();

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
    cam.near = SUN_DISTANCE - shadowExtent * 3;
    cam.far = SUN_DISTANCE + shadowExtent * 3;
    cam.updateProjectionMatrix();

    this.fill.name = 'relleno';
    scene.add(sun, sun.target, this.fill);
    this.setExtent(shadowExtent);
  }

  /** Mitad del lado cubierto por la sombra: crece cuando la cámara se aleja. */
  setExtent(extent: number) {
    const cam = this.sun.shadow.camera;
    if (cam.right === extent) return;
    cam.left = -extent;
    cam.right = extent;
    cam.top = extent;
    cam.bottom = -extent;
    cam.near = SUN_DISTANCE - extent * 3;
    cam.far = SUN_DISTANCE + extent * 3;
    cam.updateProjectionMatrix();
  }

  setSun({ elevation, azimuth, intensity, color }: SunSettings) {
    const el = elevation * DEG;
    const az = azimuth * DEG;
    this.toSun.set(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)).normalize();
    // Base de la cámara de sombra (misma que arma lookAt con up = +Y).
    this.lightRight.crossVectors(THREE.Object3D.DEFAULT_UP, this.toSun).normalize();
    this.lightUp.crossVectors(this.toSun, this.lightRight).normalize();
    this.placeSun(this.sun.target.position);
    this.sun.intensity = intensity;
    this.sun.color.set(color);
  }

  setFill({ intensity, skyColor, groundColor }: FillSettings) {
    this.fill.intensity = intensity;
    this.fill.color.set(skyColor);
    this.fill.groundColor.set(groundColor);
  }

  /**
   * La cámara de sombra acompaña al foco, redondeada a texels del shadow map sobre
   * sus propios ejes: así cada texel cubre siempre el mismo pedazo de mundo y las
   * sombras no "nadan" al caminar (regla 2 aplicada a las sombras).
   */
  follow(focus: THREE.Vector3) {
    const cam = this.sun.shadow.camera;
    const texelX = (cam.right - cam.left) / this.sun.shadow.mapSize.x;
    const texelY = (cam.top - cam.bottom) / this.sun.shadow.mapSize.y;
    const r = Math.round(focus.dot(this.lightRight) / texelX) * texelX;
    const u = Math.round(focus.dot(this.lightUp) / texelY) * texelY;
    const d = focus.dot(this.toSun);
    this.anchor.copy(this.lightRight).multiplyScalar(r).addScaledVector(this.lightUp, u).addScaledVector(this.toSun, d);
    this.placeSun(this.anchor);
  }

  private placeSun(target: THREE.Vector3) {
    this.sun.target.position.copy(target);
    this.sun.position.copy(target).addScaledVector(this.toSun, SUN_DISTANCE);
    this.sun.target.updateMatrixWorld();
    this.sun.updateMatrixWorld();
  }
}
