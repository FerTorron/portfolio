import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CUT_STUB, Cutaway, rayHitsBox } from './cutaway';

// Cámara como la del juego: mira hacia -x/-z desde arriba.
function isoCamera() {
  const camera = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 500);
  camera.position.set(100, 80, 100);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  return camera;
}

const right = new THREE.Vector3(Math.SQRT1_2, 0, -Math.SQRT1_2);
const DT = 1 / 30;

describe('corte de edificios', () => {
  it('el rayo hacia la cámara encuentra lo que está delante y no lo que está detrás', () => {
    const toCamera = new THREE.Vector3(1, 0.8, 1).normalize();
    const origin = new THREE.Vector3(0, 1.5, 0);
    expect(rayHitsBox(origin, toCamera, { x0: 3, z0: 3, x1: 9, z1: 9, body: 24, top: 30 })).toBeGreaterThan(0);
    expect(rayHitsBox(origin, toCamera, { x0: -9, z0: -9, x1: -3, z1: -3, body: 24, top: 30 })).toBe(-1);
    // Bajito y lejos: el rayo le pasa por arriba (sus tanques no cuentan).
    expect(rayHitsBox(origin, toCamera, { x0: 20, z0: 20, x1: 24, z1: 24, body: 3, top: 20 })).toBe(-1);
  });

  it('baja el edificio que tapa al jugador y lo vuelve a subir cuando se va', () => {
    const boxes = [
      { x0: 3, z0: 3, x1: 9, z1: 9, body: 24, top: 30 },
      { x0: -9, z0: -9, x1: -3, z1: -3, body: 24, top: 30 },
    ];
    const cutaway = new Cutaway(boxes);
    const camera = isoCamera();
    const behind = new THREE.Vector3(0, 0, 0);
    for (let t = 0; t < 1; t += DT) cutaway.update(DT, behind, camera, right);
    expect(cutaway.levelOf(0)).toBe(CUT_STUB);
    expect(cutaway.levelOf(1)).toBe(30);

    const inFront = new THREE.Vector3(30, 0, 30);
    for (let t = 0; t < 1.5; t += DT) cutaway.update(DT, inFront, camera, right);
    expect(cutaway.levelOf(0)).toBe(30);
  });
});
