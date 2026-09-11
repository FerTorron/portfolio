import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PPU } from '@/game/core/camera';
import type { Palette } from '@/game/core/palette';
import { canvasTexture, outlineCanvas, paintCanvas } from '@/game/core/texture';

/*
 * Palmeras de la ciudad: 48×176 px (3 × 11 unidades), unas tres alturas del
 * personaje. Dos planos cruzados con cara trasera propia y normales hacia arriba,
 * todas en un solo InstancedMesh.
 */

const W = 48;
const H = 176;

function paintPalm(p: Palette) {
  const canvas = paintCanvas(W, H, ({ px, rect }) => {
    const crownX = 24;
    const crownY = 34;
    for (let y = crownY + 2; y < H; y++) {
      const t = (H - 1 - y) / (H - crownY);
      const cx = 21 + Math.round(Math.sin(t * Math.PI * 0.55) * 4);
      const width = y > H - 8 ? 6 : 4;
      rect(cx - 1, y, width, 1, y % 5 === 0 ? p.orange : p.peach);
      px(cx - 1, y, p.coral);
      if (y % 5 === 1) px(cx + width - 2, y, p.cream);
    }
    const fronds: readonly [number, number][] = [
      [-21, 12], [21, 13], [-19, -2], [19, -3], [-11, 22], [12, 21], [-7, -17], [8, -16], [-22, 4], [22, 5], [0, -20],
    ];
    for (const [dx, dy] of fronds) {
      const controlX = crownX + dx * 0.5;
      const controlY = crownY + Math.min(dy, 0) - 10;
      const endX = crownX + dx;
      const endY = crownY + dy;
      for (let i = 0; i <= 60; i++) {
        const t = i / 60;
        const a = (1 - t) * (1 - t);
        const b = 2 * (1 - t) * t;
        const c = t * t;
        const x = Math.round(a * crownX + b * controlX + c * endX);
        const y = Math.round(a * crownY + b * controlY + c * endY);
        px(x, y, p.teal);
        px(x, y - 1, t < 0.5 ? p.teal : p.sky);
        if (i % 4 === 0 && t > 0.15) rect(x, y + 1, 1, Math.round(5 * (1 - t)) + 1, p.teal);
      }
    }
    rect(22, 33, 4, 4, p.amber);
    px(25, 35, p.orange);
  });
  outlineCanvas(canvas, p.line);
  return canvas;
}

function palmGeometry() {
  const width = W / PPU;
  const height = H / PPU;
  const quads: THREE.BufferGeometry[] = [];
  for (const angle of [Math.PI / 4, -Math.PI / 4]) {
    for (const back of [false, true]) {
      const quad = new THREE.PlaneGeometry(width, height);
      if (back) {
        const uv = quad.getAttribute('uv');
        for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
        quad.rotateY(Math.PI);
      }
      quad.translate(0, height / 2, 0).rotateY(angle);
      quads.push(quad);
    }
  }
  const geometry = mergeGeometries(quads);
  for (const quad of quads) quad.dispose();
  if (!geometry) throw new Error('No se pudo armar la palmera');
  const normal = geometry.getAttribute('normal');
  for (let i = 0; i < normal.count; i++) normal.setXYZ(i, 0, 1, 0);
  return geometry;
}

export function createCityPalms(p: Palette, positions: readonly (readonly [number, number])[]) {
  const material = new THREE.MeshLambertMaterial({ map: canvasTexture(paintPalm(p)), alphaTest: 0.5 });
  const mesh = new THREE.InstancedMesh(palmGeometry(), material, positions.length);
  const matrix = new THREE.Matrix4();
  positions.forEach(([x, z], i) => mesh.setMatrixAt(i, matrix.makeTranslation(x, 0, z)));
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  mesh.name = 'palmeras';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}
