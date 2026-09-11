import * as THREE from 'three';
import { CAMERA_PITCH, PPU, type IsoCamera } from '@/game/core/camera';
import type { Palette } from '@/game/core/palette';
import { canvasTexture, outlineCanvas, paintCanvas } from '@/game/core/texture';
import { ZONE_ENTER_RADIUS, type Zone } from './zones';

const DEG = Math.PI / 180;
const ARROW_PIXELS = 16;
/** Altura de la base de la flecha: por encima de la cabeza del personaje (3,66 u). */
const ARROW_BASE_HEIGHT = 4.2;
const BOB_PIXELS = 3;
const RING_HEIGHT = 0.02;

/**
 * Marcadores de zona: un anillo en el piso del tamaño del radio de entrada y una
 * flecha flotante. Dos InstancedMesh para todas las zonas (dos draw calls), sin
 * iluminación para que se lean igual al sol o a la sombra.
 */
export class ZoneMarkers {
  readonly rings: THREE.InstancedMesh;
  readonly arrows: THREE.InstancedMesh;

  private readonly matrix = new THREE.Matrix4();
  private readonly position = new THREE.Vector3();
  private readonly rotation = new THREE.Quaternion();
  private readonly scale = new THREE.Vector3(1, 1, 1);

  constructor(
    private readonly zones: readonly Zone[],
    p: Palette,
  ) {
    const ringPixels = Math.round(ZONE_ENTER_RADIUS * 2 * PPU);
    const ringGeometry = new THREE.PlaneGeometry(ringPixels / PPU, ringPixels / PPU).rotateX(-Math.PI / 2);
    const ringMaterial = new THREE.MeshBasicMaterial({
      map: canvasTexture(createRingSprite(p, ringPixels)),
      alphaTest: 0.5,
    });
    this.rings = new THREE.InstancedMesh(ringGeometry, ringMaterial, zones.length);
    this.rings.name = 'marcadores-anillo';
    zones.forEach((zone, i) => {
      this.rings.setMatrixAt(i, this.matrix.makeTranslation(zone.x, RING_HEIGHT, zone.z));
    });

    const arrowWidth = ARROW_PIXELS / PPU;
    // Estirada como los personajes: vista desde la cámara mide exactamente 16 px de alto.
    const arrowHeight = arrowWidth / Math.cos(CAMERA_PITCH * DEG);
    const arrowGeometry = new THREE.PlaneGeometry(arrowWidth, arrowHeight).translate(0, arrowHeight / 2, 0);
    const arrowMaterial = new THREE.MeshBasicMaterial({
      map: canvasTexture(createArrowSprite(p)),
      alphaTest: 0.5,
    });
    this.arrows = new THREE.InstancedMesh(arrowGeometry, arrowMaterial, zones.length);
    this.arrows.name = 'marcadores-flecha';
    // Las matrices cambian cada frame: una esfera de culling calculada una vez no las seguiría.
    this.arrows.frustumCulled = false;
  }

  /** Vaivén de a píxeles internos enteros, con la posición redondeada a la grilla. */
  update(iso: IsoCamera, timeSeconds: number) {
    // Una unidad vertical del mundo se ve cos(pitch) × PPU píxeles.
    const worldPerPixel = 1 / (PPU * Math.cos(iso.pitchDeg * DEG));
    this.rotation.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, iso.yawDeg * DEG);
    this.zones.forEach((zone, i) => {
      const lift = Math.round(((Math.sin(timeSeconds * 3 + i * 0.9) + 1) / 2) * BOB_PIXELS);
      this.position.set(zone.x, ARROW_BASE_HEIGHT + lift * worldPerPixel, zone.z);
      iso.snapToPixelGrid(this.position);
      this.arrows.setMatrixAt(i, this.matrix.compose(this.position, this.rotation, this.scale));
    });
    this.arrows.instanceMatrix.needsUpdate = true;
  }

  setVisible(visible: boolean) {
    this.rings.visible = visible;
    this.arrows.visible = visible;
  }
}

function createRingSprite(p: Palette, size: number) {
  const center = size / 2;
  // Deja un píxel libre en el borde para el contorno.
  const outer = center - 1.5;
  const canvas = paintCanvas(size, size, ({ px }) => {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const d = Math.hypot(x + 0.5 - center, y + 0.5 - center);
        if (d <= outer && d > outer - 2) px(x, y, p.pink);
      }
    }
  });
  outlineCanvas(canvas, p.line);
  return canvas;
}

function createArrowSprite(p: Palette) {
  const canvas = paintCanvas(ARROW_PIXELS, ARROW_PIXELS, ({ px, rect }) => {
    // Tallo
    rect(6, 1, 4, 6, p.pink);
    rect(8, 1, 2, 6, p.coral);
    rect(6, 1, 1, 6, p.cream);
    // Punta hacia abajo, de 14 px de ancho a 2
    for (let y = 7; y <= 13; y++) {
      const half = 14 - y;
      rect(8 - half, y, half * 2, 1, p.pink);
      rect(8, y, half, 1, p.coral);
      px(8 - half, y, p.cream);
    }
  });
  outlineCanvas(canvas, p.line);
  return canvas;
}
