import * as THREE from 'three';

/** Píxeles internos por unidad de mundo: un sprite de 32 px mide 2 unidades. */
export const PPU = 16;

export const CAMERA_PITCH = 35;
export const CAMERA_YAW = 45;

const DEG = Math.PI / 180;

/** Cámara ortográfica de rotación fija que sigue un foco solo en posición. */
export class IsoCamera {
  /** Distancia del foco a la cámara sobre el eje de visión. */
  readonly distance = 100;
  readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, this.distance - 60, this.distance + 60);
  /** Punto del mundo que la cámara quiere centrar. */
  readonly focus = new THREE.Vector3();
  snap = true;

  private readonly right = new THREE.Vector3();
  private readonly up = new THREE.Vector3();
  private readonly forward = new THREE.Vector3();

  constructor(pitchDeg = CAMERA_PITCH, yawDeg = CAMERA_YAW) {
    this.setAngles(pitchDeg, yawDeg);
  }

  setAngles(pitchDeg: number, yawDeg: number) {
    this.camera.rotation.set(-pitchDeg * DEG, yawDeg * DEG, 0, 'YXZ');
    this.camera.updateMatrixWorld(true);
    const m = this.camera.matrixWorld;
    this.right.setFromMatrixColumn(m, 0).normalize();
    this.up.setFromMatrixColumn(m, 1).normalize();
    this.forward.setFromMatrixColumn(m, 2).normalize().negate();
  }

  /** El frustum sale de la resolución interna, así los objetos miden lo mismo en cualquier pantalla. */
  setViewport(internalWidth: number, internalHeight: number) {
    const halfWidth = internalWidth / PPU / 2;
    const halfHeight = internalHeight / PPU / 2;
    this.camera.left = -halfWidth;
    this.camera.right = halfWidth;
    this.camera.top = halfHeight;
    this.camera.bottom = -halfHeight;
    this.camera.updateProjectionMatrix();
  }

  /**
   * Regla 2 (sin temblequeo): el foco se proyecta sobre los ejes derecha y arriba
   * de la cámara y se redondea a múltiplos de un píxel interno. Así cada píxel
   * muestrea siempre los mismos puntos del mundo, solo desplazados.
   */
  update() {
    let r = this.focus.dot(this.right);
    let u = this.focus.dot(this.up);
    const d = this.focus.dot(this.forward);
    if (this.snap) {
      r = Math.round(r * PPU) / PPU;
      u = Math.round(u * PPU) / PPU;
    }
    this.camera.position
      .copy(this.right)
      .multiplyScalar(r)
      .addScaledVector(this.up, u)
      .addScaledVector(this.forward, d - this.distance);
    this.camera.updateMatrixWorld();
  }

  /** Desalineación de la cámara respecto de la grilla, en píxeles internos (0 = alineada). */
  gridError() {
    const r = this.camera.position.dot(this.right) * PPU;
    const u = this.camera.position.dot(this.up) * PPU;
    return Math.max(Math.abs(r - Math.round(r)), Math.abs(u - Math.round(u)));
  }
}
