import * as THREE from 'three';
import type { IsoCamera } from '@/game/core/camera';
import type { Palette } from '@/game/core/palette';
import { canvasTexture, paintCanvas } from '@/game/core/texture';
import {
  createBusModel,
  createCarModel,
  createConvertibleModel,
  createDeliveryBikeModel,
  createDeliveryMotoModel,
  type VehicleModel,
} from '@/game/entities/vehicle-models';
import type { VehicleKind } from './layout';
import { VARIANTS, type Traffic } from './traffic';

/**
 * En las vueltas el giro avanza de a 7,5°: una caja pixelada que rota continuo titila
 * en cada frame, y con pasos más grandes el modelo se despega del carril.
 */
const TURN_STEP = Math.PI / 24;

/** Haz de los faros sobre el piso, delante de la trompa. */
const BEAM = { width: 4, length: 7 } as const;
const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** Trapecio tramado que se abre y se apaga con la distancia (fila 0 = junto a la trompa). */
function beamCanvas(p: Palette) {
  const w = BEAM.width * 16;
  const h = BEAM.length * 16;
  return paintCanvas(w, h, ({ px }) => {
    for (let y = 0; y < h; y++) {
      const t = (y + 0.5) / h;
      const half = (0.65 + 0.35 * t) * (w / 2);
      for (let x = 0; x < w; x++) {
        const across = Math.abs(x + 0.5 - w / 2) / half;
        if (across >= 1) continue;
        const intensity = (1 - t) ** 1.2 * (1 - across * across * 0.6);
        const threshold = ((BAYER4[(y % 4) * 4 + (x % 4)] ?? 0) + 0.5) / 16;
        if (intensity * 0.95 > threshold) px(x, y, p.cream);
      }
    }
  });
}

/** Un InstancedMesh por modelo; cada frame copia posición y rumbo de la simulación. */
export class TrafficView {
  readonly meshes: THREE.InstancedMesh[] = [];
  private readonly slots: ({ mesh: THREE.InstancedMesh; index: number } | undefined)[] = [];
  private readonly materials: THREE.MeshLambertMaterial[] = [];
  private readonly beams: THREE.InstancedMesh;
  private readonly beamMaterial: THREE.MeshBasicMaterial;
  private readonly beamColor: THREE.Color;
  private readonly matrix = new THREE.Matrix4();
  private readonly position = new THREE.Vector3();
  private readonly snapped = new THREE.Vector3();
  private readonly rotation = new THREE.Quaternion();
  private readonly scale = new THREE.Vector3(1, 1, 1);
  /** Los vehículos que no circulan a esta hora quedan con escala cero. */
  private readonly hidden = new THREE.Vector3(0, 0, 0);
  private readonly up = new THREE.Vector3(0, 1, 0);

  constructor(
    p: Palette,
    private readonly traffic: Traffic,
  ) {
    const models: Record<VehicleKind, VehicleModel[]> = {
      auto: [...[p.pink, p.sky, p.amber, p.teal, p.cream].map((body) => createCarModel(p, body)), createConvertibleModel(p, p.coral)],
      colectivo: [createBusModel(p, p.teal, p.pink), createBusModel(p, p.cream, p.coral), createBusModel(p, p.night, p.amber, { fileteado: true })],
      moto: [createDeliveryMotoModel(p, p.night), createDeliveryMotoModel(p, p.cream)],
      bici: [createDeliveryBikeModel(p)],
    };
    for (const kind of ['auto', 'colectivo', 'moto', 'bici'] as const) {
      if (models[kind].length !== VARIANTS[kind]) throw new Error(`Faltan modelos de ${kind}`);
      models[kind].forEach((model, variant) => {
        const users = traffic.vehicles.filter((v) => v.kind === kind && v.variant === variant);
        if (users.length === 0) {
          model.geometry.dispose();
          model.material.map?.dispose();
          model.material.emissiveMap?.dispose();
          model.material.dispose();
          return;
        }
        const mesh = new THREE.InstancedMesh(model.geometry, model.material, users.length);
        mesh.name = `transito-${kind}-${variant}`;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        // Las instancias recorren todo el mapa: la esfera del mesh no sirve para descartar.
        mesh.frustumCulled = false;
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.meshes.push(mesh);
        this.materials.push(model.material);
        users.forEach((vehicle, index) => {
          this.slots[traffic.vehicles.indexOf(vehicle)] = { mesh, index };
        });
      });
    }

    this.beamColor = new THREE.Color(p.cream).lerp(new THREE.Color(p.amber), 0.5);
    this.beamMaterial = new THREE.MeshBasicMaterial({
      map: canvasTexture(beamCanvas(p)),
      alphaTest: 0.5,
      color: this.beamColor.clone(),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const beamGeometry = new THREE.PlaneGeometry(BEAM.width, BEAM.length).rotateX(-Math.PI / 2).translate(0, 0.05, BEAM.length / 2);
    this.beams = new THREE.InstancedMesh(beamGeometry, this.beamMaterial, traffic.vehicles.length);
    this.beams.name = 'transito-luces-piso';
    this.beams.frustumCulled = false;
    this.beams.visible = false;
    this.beams.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.meshes.push(this.beams);
  }

  update(iso: IsoCamera) {
    this.traffic.vehicles.forEach((vehicle, i) => {
      const { x, z, dirX, dirZ } = vehicle.sample;
      const yaw = Math.round(Math.atan2(dirX, dirZ) / TURN_STEP) * TURN_STEP;
      this.rotation.setFromAxisAngle(this.up, yaw);
      const scale = vehicle.active ? this.scale : this.hidden;
      const slot = this.slots[i];
      if (slot) {
        this.position.set(x, 0, z);
        iso.snapToPixelGrid(this.position, this.snapped);
        slot.mesh.setMatrixAt(slot.index, this.matrix.compose(this.snapped, this.rotation, scale));
      }
      this.position.set(x + (dirX * vehicle.length) / 2, 0, z + (dirZ * vehicle.length) / 2);
      iso.snapToPixelGrid(this.position, this.snapped);
      // La bici no tiene faro que ilumine el piso.
      this.beams.setMatrixAt(i, this.matrix.compose(this.snapped, this.rotation, vehicle.kind === 'bici' ? this.hidden : scale));
    });
    for (const mesh of this.meshes) mesh.instanceMatrix.needsUpdate = true;
  }

  /** 0 de día, 1 de noche: faros, luces traseras y ventanillas prendidas, y el haz en el piso. */
  setNight(amount: number) {
    for (const material of this.materials) material.emissiveIntensity = amount * 1.4;
    this.beams.visible = amount > 0.05;
    this.beamMaterial.color.copy(this.beamColor).multiplyScalar(0.3 * amount);
  }
}
