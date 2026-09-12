import * as THREE from 'three';
import { CAMERA_PITCH, PPU, type IsoCamera } from '@/game/core/camera';
import { canvasTexture } from '@/game/core/texture';
import { createSunFacingDepthMaterial, sunFacingYaw } from './facing';

const DEG = Math.PI / 180;

export interface BillboardOptions {
  canvas: HTMLCanvasElement;
  /** Frames dispuestos en horizontal dentro del canvas. */
  frames?: number;
  x: number;
  y: number;
  z: number;
  iso: IsoCamera;
  /** Con luz (se oscurece a la sombra) o sin luz (carteles de neón). */
  lit: boolean;
  castShadow: boolean;
  name?: string;
  /** Corrimiento hacia la derecha de la pantalla, en unidades (una bandera colgada de su mástil). */
  offsetRight?: number;
}

/**
 * Cartel o sprite fijo que mira a la cámara, 1:1 con los píxeles internos como los
 * personajes: plano vertical estirado 1/cos(35°) y posición redondeada a la grilla.
 */
export class Billboard {
  readonly mesh: THREE.Mesh;
  private readonly texture: THREE.CanvasTexture;
  private readonly frames: number;
  private readonly shadowYawDelta = { value: 0 };
  /** Posición sin redondear: la grilla cambia con cada giro de la cámara. */
  private readonly base: THREE.Vector3;
  private readonly anchor = new THREE.Vector3();
  private readonly offsetRight: number;
  private cameraYaw = 0;
  private sunYaw = 0;

  constructor(options: BillboardOptions) {
    this.frames = options.frames ?? 1;
    const frameWidth = options.canvas.width / this.frames;
    const width = frameWidth / PPU;
    const height = options.canvas.height / PPU / Math.cos(CAMERA_PITCH * DEG);
    this.texture = canvasTexture(options.canvas, [1 / this.frames, 1]);

    const geometry = new THREE.PlaneGeometry(width, height).translate(0, height / 2, 0);
    const material = options.lit
      ? new THREE.MeshLambertMaterial({ map: this.texture, alphaTest: 0.5 })
      : new THREE.MeshBasicMaterial({ map: this.texture, alphaTest: 0.5 });
    if (options.lit) {
      const normal = geometry.getAttribute('normal');
      for (let i = 0; i < normal.count; i++) normal.setXYZ(i, 0, 1, 0);
    }

    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.name = options.name ?? 'cartel';
    this.base = new THREE.Vector3(options.x, options.y, options.z);
    this.offsetRight = options.offsetRight ?? 0;
    this.mesh.receiveShadow = options.lit;
    if (options.castShadow) {
      material.shadowSide = THREE.DoubleSide;
      this.mesh.castShadow = true;
      this.mesh.customDepthMaterial = createSunFacingDepthMaterial(this.shadowYawDelta);
    }
    this.setView(options.iso);
    this.setFrame(0);
  }

  /** Mueve la base (sin redondear) y la vuelve a alinear a la grilla: carteles que vuelan. */
  setPosition(x: number, y: number, z: number, iso: IsoCamera) {
    this.base.set(x, y, z);
    this.setView(iso);
  }

  setFrame(frame: number) {
    this.texture.offset.x = (frame % this.frames) / this.frames;
  }

  /** Mira a la cámara y se redondea a la grilla de su orientación actual. */
  setView(iso: IsoCamera) {
    this.cameraYaw = iso.yawDeg * DEG;
    this.mesh.rotation.y = this.cameraYaw;
    // Derecha de la pantalla proyectada en el piso: (cos, -sin).
    this.anchor.set(
      this.base.x + Math.cos(this.cameraYaw) * this.offsetRight,
      this.base.y,
      this.base.z - Math.sin(this.cameraYaw) * this.offsetRight,
    );
    iso.snapToPixelGrid(this.anchor, this.mesh.position);
    this.updateShadowYaw();
  }

  setSunAzimuth(azimuthDeg: number) {
    this.sunYaw = sunFacingYaw(azimuthDeg);
    this.updateShadowYaw();
  }

  /**
   * Mitad del ancho proyectado sobre un eje del mundo: cuánto hay que separarlo de una
   * pared. Vale para los cuatro giros de la cámara: el plano siempre queda a 45° de la pared.
   */
  static wallClearance(canvas: HTMLCanvasElement, frames = 1) {
    return (canvas.width / frames / PPU / 2) * Math.SQRT1_2 + 0.15;
  }

  private updateShadowYaw() {
    this.shadowYawDelta.value = this.sunYaw - this.cameraYaw;
  }
}
