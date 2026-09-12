import * as THREE from 'three';
import { CAMERA_PITCH, type IsoCamera } from '@/game/core/camera';
import type { Palette } from '@/game/core/palette';
import { seeded } from './layout';

/*
 * Lluvia en pixel art: rayitas de 1×6 píxeles que caen alrededor del foco de la
 * cámara, redondeadas a la grilla y de frente a la cámara; al tocar el piso dejan una
 * salpicadura corta. Dos InstancedMesh, sin partículas de three.
 */

const DROPS = 480;
/** Lado del cuadrado alrededor del foco donde llueve, sin zoom. */
const AREA = 46;
/** Con la cámara alejada al máximo el área es el doble de lado: cuatro veces las gotas. */
const MAX_DROPS = DROPS * 4;
const TOP = 24;
const FALL_SPEED = 26;
const SPLASH_SECONDS = 0.14;
const DEG = Math.PI / 180;
const STRETCH = 1 / Math.cos(CAMERA_PITCH * DEG);

const wrap = (value: number, size: number) => ((value % size) + size) % size;

interface Drop {
  x: number;
  y: number;
  z: number;
  splash: number;
}

export class Rain {
  readonly objects: THREE.Object3D[];
  private readonly drops: THREE.InstancedMesh;
  private readonly splashes: THREE.InstancedMesh;
  private readonly state: Drop[] = [];
  private readonly random = seeded(71);
  private readonly matrix = new THREE.Matrix4();
  private readonly position = new THREE.Vector3();
  private readonly snapped = new THREE.Vector3();
  private readonly rotation = new THREE.Quaternion();
  private readonly one = new THREE.Vector3(1, 1, 1);
  private readonly wide = new THREE.Vector3(1.5, 1, 1);
  private readonly zero = new THREE.Vector3(0, 0, 0);
  private readonly up = new THREE.Vector3(0, 1, 0);
  private amount = 0;
  private density = 1;
  private area = AREA;

  constructor(p: Palette) {
    const drop = new THREE.PlaneGeometry(1 / 16, (6 / 16) * STRETCH).translate(0, (3 / 16) * STRETCH, 0);
    const splash = new THREE.PlaneGeometry(4 / 16, (2 / 16) * STRETCH).translate(0, (1 / 16) * STRETCH, 0);
    this.drops = new THREE.InstancedMesh(drop, new THREE.MeshBasicMaterial({ color: new THREE.Color(p.sky).lerp(new THREE.Color(p.cream), 0.4) }), MAX_DROPS);
    this.splashes = new THREE.InstancedMesh(splash, new THREE.MeshBasicMaterial({ color: new THREE.Color(p.cream) }), MAX_DROPS);
    this.drops.name = 'lluvia';
    this.splashes.name = 'salpicaduras';
    for (const mesh of [this.drops, this.splashes]) {
      mesh.frustumCulled = false;
      mesh.visible = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    }
    // Coordenadas en [0, 1): se escalan al área actual, así el zoom no reacomoda las gotas.
    for (let i = 0; i < MAX_DROPS; i++) this.state.push({ x: this.random(), y: this.random() * TOP, z: this.random(), splash: -1 });
    this.objects = [this.drops, this.splashes];
  }

  /** 0 sin lluvia, 1 lluvia plena: cuántas gotas caen. */
  setAmount(amount: number) {
    this.amount = amount;
    this.drops.visible = amount > 0.01;
    this.splashes.visible = amount > 0.01;
  }

  /** Parte de las gotas que caen (1 todas): el modo liviano deja caer menos. */
  setDensity(scale: number) {
    this.density = Math.min(1, Math.max(0, scale));
  }

  /** Escala del área de lluvia respecto de la vista sin zoom (1 a 2). */
  setArea(scale: number) {
    this.area = AREA * Math.min(2, Math.max(1, scale));
  }

  update(deltaSeconds: number, iso: IsoCamera) {
    if (!this.drops.visible) return;
    const dt = Math.min(Math.max(deltaSeconds, 0), 0.1);
    const density = (this.area / AREA) ** 2;
    const count = Math.min(MAX_DROPS, Math.round(DROPS * density * this.density * Math.min(1, this.amount)));
    this.drops.count = count;
    this.splashes.count = count;
    this.rotation.setFromAxisAngle(this.up, iso.yawDeg * DEG);
    const { x: fx, z: fz } = iso.focus;
    const area = this.area;
    const half = area / 2;
    for (let i = 0; i < count; i++) {
      const d = this.state[i];
      if (!d) continue;
      if (d.splash >= 0) {
        d.splash += dt;
        if (d.splash > SPLASH_SECONDS) {
          d.splash = -1;
          d.y = TOP * (0.7 + this.random() * 0.3);
          d.x = this.random();
          d.z = this.random();
        }
      } else {
        d.y -= FALL_SPEED * dt;
        if (d.y <= 0) {
          d.y = 0;
          d.splash = 0;
        }
      }
      // Coordenadas fijas en el mundo que se repiten alrededor del foco: no resbalan al caminar.
      const wx = fx + wrap(d.x * area - fx, area) - half;
      const wz = fz + wrap(d.z * area - fz, area) - half;
      this.position.set(wx, d.y, wz);
      iso.snapToPixelGrid(this.position, this.snapped);
      this.drops.setMatrixAt(i, this.matrix.compose(this.snapped, this.rotation, d.splash >= 0 ? this.zero : this.one));
      this.splashes.setMatrixAt(
        i,
        this.matrix.compose(this.snapped, this.rotation, d.splash < 0 ? this.zero : d.splash > SPLASH_SECONDS / 2 ? this.wide : this.one),
      );
    }
    this.drops.instanceMatrix.needsUpdate = true;
    this.splashes.instanceMatrix.needsUpdate = true;
  }
}
