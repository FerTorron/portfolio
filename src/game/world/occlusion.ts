import * as THREE from 'three';

/*
 * Recorte alrededor del jugador: lo que queda entre la cámara y el personaje
 * (fachadas, techos, el Obelisco) se agujerea en un círculo con borde tramado, así
 * nunca se pierde de vista detrás de un edificio. Trabaja sobre gl_FragCoord del
 * render interno: cada píxel se descarta entero y el borde respeta la grilla.
 */

const CHUNK = /* glsl */ `
uniform vec2 uCutCenter;
uniform float uCutDepth;
uniform float uCutRadius;
uniform float uCutFeather;

float cutBayer2(vec2 a) {
  return mod(2.0 * a.x + 3.0 * a.y, 4.0);
}

void occlusionCutout() {
  if (gl_FragCoord.z >= uCutDepth) return;
  vec2 cell = floor(gl_FragCoord.xy);
  float amount = clamp((uCutRadius - distance(cell + 0.5, uCutCenter)) / uCutFeather, 0.0, 1.0);
  if (amount <= 0.0) return;
  // La trama se ancla al centro del círculo: se mueve con el jugador y no se arrastra por el borde.
  vec2 a = mod(cell - floor(uCutCenter), 4.0);
  float threshold = (4.0 * cutBayer2(mod(a, 2.0)) + cutBayer2(floor(a / 2.0)) + 0.5) / 16.0;
  if (amount > threshold) discard;
}
`;

export class OcclusionCutout {
  enabled = true;
  private readonly uniforms = {
    uCutCenter: { value: new THREE.Vector2() },
    uCutDepth: { value: -1 },
    uCutRadius: { value: 64 },
    uCutFeather: { value: 22 },
  };
  private readonly point = new THREE.Vector3();
  private readonly size = new THREE.Vector2();

  /**
   * @param target posición de los pies ya redondeada a la grilla (la del sprite): con la
   *   posición continua el centro salta un píxel ida y vuelta al caminar
   * @param height altura del centro del personaje sobre sus pies
   * @param depthMargin cuánto más cerca de la cámara que el personaje tiene que estar algo para recortarse
   */
  constructor(
    private readonly target: THREE.Vector3,
    private readonly height = 1.5,
    private readonly depthMargin = 2,
  ) {}

  /** Inyecta el recorte en el material del mesh y actualiza el círculo en cada render. */
  attach(mesh: THREE.Mesh) {
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of materials) this.inject(material);
    const previous = mesh.onBeforeRender;
    mesh.onBeforeRender = (renderer, scene, camera, geometry, material, group) => {
      previous.call(mesh, renderer, scene, camera, geometry, material, group);
      this.update(renderer, camera);
    };
  }

  private inject(material: THREE.Material) {
    const previous = material.onBeforeCompile;
    material.onBeforeCompile = (shader, renderer) => {
      previous.call(material, shader, renderer);
      Object.assign(shader.uniforms, this.uniforms);
      shader.fragmentShader = shader.fragmentShader.replace('void main() {', `${CHUNK}\nvoid main() {\n\tocclusionCutout();`);
    };
    const key = material.customProgramCacheKey.bind(material);
    material.customProgramCacheKey = () => `${key()}|vice-aires-cutout`;
    material.needsUpdate = true;
  }

  private update(renderer: THREE.WebGLRenderer, camera: THREE.Camera) {
    if (!this.enabled || !(camera instanceof THREE.OrthographicCamera)) {
      this.uniforms.uCutDepth.value = -1;
      return;
    }
    const renderTarget = renderer.getRenderTarget();
    if (renderTarget) this.size.set(renderTarget.width, renderTarget.height);
    else renderer.getDrawingBufferSize(this.size);

    this.point.copy(this.target);
    this.point.y += this.height;
    this.point.project(camera);
    this.uniforms.uCutCenter.value.set(
      Math.round((this.point.x * 0.5 + 0.5) * this.size.x) + 0.5,
      Math.round((this.point.y * 0.5 + 0.5) * this.size.y) + 0.5,
    );
    // Ortográfica: la profundidad de ventana es lineal, 1/(far - near) por unidad.
    this.uniforms.uCutDepth.value = this.point.z * 0.5 + 0.5 - this.depthMargin / (camera.far - camera.near);
  }
}
