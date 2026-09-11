import * as THREE from 'three';
import type { IsoCamera } from '@/game/core/camera';
import type { Palette } from '@/game/core/palette';
import { createBusModel, createCarModel, type VehicleModel } from '@/game/entities/vehicle-models';
import type { VehicleKind } from './layout';
import { VARIANTS, type Traffic } from './traffic';

/**
 * En las vueltas el giro avanza de a 7,5°: una caja pixelada que rota continuo titila
 * en cada frame, y con pasos más grandes el modelo se despega del carril.
 */
const TURN_STEP = Math.PI / 24;

/** Un InstancedMesh por modelo; cada frame copia posición y rumbo de la simulación. */
export class TrafficView {
  readonly meshes: THREE.InstancedMesh[] = [];
  private readonly slots: ({ mesh: THREE.InstancedMesh; index: number } | undefined)[] = [];
  private readonly matrix = new THREE.Matrix4();
  private readonly position = new THREE.Vector3();
  private readonly snapped = new THREE.Vector3();
  private readonly rotation = new THREE.Quaternion();
  private readonly scale = new THREE.Vector3(1, 1, 1);
  private readonly up = new THREE.Vector3(0, 1, 0);

  constructor(
    p: Palette,
    private readonly traffic: Traffic,
  ) {
    const models: Record<VehicleKind, VehicleModel[]> = {
      auto: [p.pink, p.sky, p.amber, p.teal, p.cream].map((body) => createCarModel(p, body)),
      colectivo: [createBusModel(p, p.teal, p.pink), createBusModel(p, p.cream, p.coral)],
    };
    for (const kind of ['auto', 'colectivo'] as const) {
      if (models[kind].length !== VARIANTS[kind]) throw new Error(`Faltan modelos de ${kind}`);
      models[kind].forEach((model, variant) => {
        const users = traffic.vehicles.filter((v) => v.kind === kind && v.variant === variant);
        if (users.length === 0) {
          model.geometry.dispose();
          model.material.map?.dispose();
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
        users.forEach((vehicle, index) => {
          this.slots[traffic.vehicles.indexOf(vehicle)] = { mesh, index };
        });
      });
    }
  }

  update(iso: IsoCamera) {
    this.traffic.vehicles.forEach((vehicle, i) => {
      const slot = this.slots[i];
      if (!slot) return;
      this.position.set(vehicle.sample.x, 0, vehicle.sample.z);
      iso.snapToPixelGrid(this.position, this.snapped);
      const yaw = Math.round(Math.atan2(vehicle.sample.dirX, vehicle.sample.dirZ) / TURN_STEP) * TURN_STEP;
      this.rotation.setFromAxisAngle(this.up, yaw);
      slot.mesh.setMatrixAt(slot.index, this.matrix.compose(this.snapped, this.rotation, this.scale));
    });
    for (const mesh of this.meshes) mesh.instanceMatrix.needsUpdate = true;
  }
}
