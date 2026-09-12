import * as THREE from 'three';
import { CAMERA_PITCH, PPU, type IsoCamera } from '@/game/core/camera';
import type { Palette } from '@/game/core/palette';
import { canvasTexture } from '@/game/core/texture';
import * as art from './art';
import { STICKERS } from './stickers';

const DEG = Math.PI / 180;
/** Apenas sobre el piso: el redondeo a la grilla la puede bajar hasta 1/32 u. */
const LIFT = 0.06;
/** Luz propia para que se encuentren de noche sin brillar como un cartel. */
const GLOW = 0.3;

interface GroundSticker {
  mesh: THREE.Mesh;
  texture: THREE.CanvasTexture;
  base: THREE.Vector3;
}

/**
 * Las figuritas que faltan juntar, tiradas en el piso: un plano horizontal que gira con la
 * cámara y se estira 1/sin(35°) en profundidad, así cada píxel del dibujo es un píxel de pantalla.
 */
export class StickersView {
  readonly objects: THREE.Object3D[] = [];
  private readonly stickers = new Map<string, GroundSticker>();

  constructor(p: Palette, iso: IsoCamera) {
    const width = art.STICKER_CARD.width / PPU;
    const depth = art.STICKER_CARD.height / PPU / Math.sin(CAMERA_PITCH * DEG);
    const geometry = new THREE.PlaneGeometry(width, depth).rotateX(-Math.PI / 2);
    STICKERS.forEach((sticker, i) => {
      const texture = canvasTexture(art.stickerCard(p, sticker, i % 2 === 0 ? 1 : -1), [0.5, 1]);
      const material = new THREE.MeshLambertMaterial({
        map: texture,
        emissive: 0xffffff,
        emissiveMap: texture,
        emissiveIntensity: GLOW,
        alphaTest: 0.5,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = 'figurita';
      mesh.receiveShadow = true;
      const entry = { mesh, texture, base: new THREE.Vector3(sticker.x, LIFT, sticker.z) };
      this.stickers.set(sticker.id, entry);
      this.objects.push(mesh);
      place(entry, iso);
    });
  }

  setCollected(collected: ReadonlySet<string>) {
    for (const [id, { mesh }] of this.stickers) mesh.visible = !collected.has(id);
  }

  update(timeSeconds: number, iso: IsoCamera) {
    STICKERS.forEach((sticker, i) => {
      const entry = this.stickers.get(sticker.id);
      if (!entry?.mesh.visible) return;
      place(entry, iso);
      entry.texture.offset.x = (Math.floor(timeSeconds * 2 + i * 0.5) % 2) / 2;
    });
  }
}

/** Mira a la cámara como una calcomanía en el piso y se redondea a la grilla de píxeles. */
function place({ mesh, base }: GroundSticker, iso: IsoCamera) {
  mesh.rotation.y = iso.yawDeg * DEG;
  iso.snapToPixelGrid(base, mesh.position);
}
