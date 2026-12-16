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
  /**
   * Profundidad visible a cada lado del foco. Con la cámara alejada, la esquina de abajo
   * de la pantalla toma edificios altos a más de 60 u hacia la cámara: con menos margen
   * el plano cercano los recortaba y se veía su interior.
   */
  readonly depthRange = 160;
  readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, this.distance - this.depthRange, this.distance + this.depthRange);
  private readonly rayNear = new THREE.Vector3();
  private readonly rayFar = new THREE.Vector3();
  /** Punto del mundo que la cámara quiere centrar. */
  readonly focus = new THREE.Vector3();
  snap = true;
  /**
   * Diferencia entre el foco continuo y el redondeado en el último update, en
   * píxeles internos (x hacia la derecha, y hacia arriba). Entre -0.5 y 0.5.
   */
  readonly subpixelOffset = { x: 0, y: 0 };

  private pitch = CAMERA_PITCH;
  private yaw = CAMERA_YAW;
  private readonly right = new THREE.Vector3();
  private readonly up = new THREE.Vector3();
  private readonly forward = new THREE.Vector3();
  private readonly snappedFocus = new THREE.Vector3();

  constructor(pitchDeg = CAMERA_PITCH, yawDeg = CAMERA_YAW) {
    this.setAngles(pitchDeg, yawDeg);
  }

  get pitchDeg() {
    return this.pitch;
  }

  get yawDeg() {
    return this.yaw;
  }

  setAngles(pitchDeg: number, yawDeg: number) {
    this.pitch = pitchDeg;
    this.yaw = yawDeg;
    this.camera.rotation.set(-pitchDeg * DEG, yawDeg * DEG, 0, 'YXZ');
    this.camera.updateMatrixWorld(true);
    const m = this.camera.matrixWorld;
    this.right.setFromMatrixColumn(m, 0).normalize();
    this.up.setFromMatrixColumn(m, 1).normalize();
    this.forward.setFromMatrixColumn(m, 2).normalize().negate();
  }

  /** Direcciones del piso que en pantalla se ven hacia la derecha y hacia arriba. */
  groundAxes(outRight: THREE.Vector3, outUp: THREE.Vector3) {
    const yaw = this.yaw * DEG;
    outRight.set(Math.cos(yaw), 0, -Math.sin(yaw));
    outUp.set(-Math.sin(yaw), 0, -Math.cos(yaw));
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
   * Redondea un punto a la grilla de píxeles internos sobre los ejes derecha y
   * arriba de la cámara. La profundidad no cambia. Se usa para la cámara y para
   * todo lo que se mueve (regla 1 y 2).
   */
  snapToPixelGrid(point: THREE.Vector3, out: THREE.Vector3 = point) {
    const r = Math.round(point.dot(this.right) * PPU) / PPU;
    const u = Math.round(point.dot(this.up) * PPU) / PPU;
    const d = point.dot(this.forward);
    return out.copy(this.right).multiplyScalar(r).addScaledVector(this.up, u).addScaledVector(this.forward, d);
  }

  /**
   * El punto a altura `y` del mundo que se ve en (ndcX, ndcY) de la pantalla (-1 a 1): dónde
   * apunta el mouse. Usa la cámara tal como se dibujó el último cuadro.
   */
  pointAt(ndcX: number, ndcY: number, y: number, out: THREE.Vector3) {
    this.rayNear.set(ndcX, ndcY, -1).unproject(this.camera);
    this.rayFar.set(ndcX, ndcY, 1).unproject(this.camera).sub(this.rayNear);
    if (Math.abs(this.rayFar.y) < 1e-9) return null;
    return out.copy(this.rayNear).addScaledVector(this.rayFar, (y - this.rayNear.y) / this.rayFar.y);
  }

  /** Regla 2 (sin temblequeo): la cámara se posiciona con el foco redondeado a la grilla. */
  update() {
    if (this.snap) {
      const r = this.focus.dot(this.right) * PPU;
      const u = this.focus.dot(this.up) * PPU;
      this.subpixelOffset.x = r - Math.round(r);
      this.subpixelOffset.y = u - Math.round(u);
      this.snapToPixelGrid(this.focus, this.snappedFocus);
    } else {
      this.subpixelOffset.x = 0;
      this.subpixelOffset.y = 0;
      this.snappedFocus.copy(this.focus);
    }
    this.camera.position.copy(this.snappedFocus).addScaledVector(this.forward, -this.distance);
    this.camera.updateMatrixWorld();
  }

  /** Desalineación de la cámara respecto de la grilla, en píxeles internos (0 = alineada). */
  gridError() {
    const r = this.camera.position.dot(this.right) * PPU;
    const u = this.camera.position.dot(this.up) * PPU;
    return Math.max(Math.abs(r - Math.round(r)), Math.abs(u - Math.round(u)));
  }
}
