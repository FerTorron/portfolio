import { HalfFloatType, WebGLRenderTarget, type Camera, type Scene, type ShaderMaterial, type WebGLRenderer } from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPixelatedPass } from 'three/addons/postprocessing/RenderPixelatedPass.js';

export interface PixelGrid {
  deviceWidth: number;
  deviceHeight: number;
  /** Píxeles físicos por lado de cada píxel interno. */
  scale: number;
  /** Píxeles internos extra a cada lado, fuera de pantalla (para el desplazamiento subpíxel). */
  margin: number;
  /** Resolución interna que cubre la pantalla. Siempre par. */
  visibleWidth: number;
  visibleHeight: number;
  /** Resolución interna renderizada: la visible más el margen de ambos lados. */
  internalWidth: number;
  internalHeight: number;
  bufferWidth: number;
  bufferHeight: number;
}

export const GRID_MARGIN = 1;

const ceilEven = (n: number) => Math.ceil(n / 2) * 2;

/**
 * Elige una escala entera k para que el lado corto interno quede lo más cerca posible
 * del objetivo (en horizontal, la altura; en un celular vertical, el ancho: si no, se
 * ve una franja de 10 unidades), y un buffer de exactamente interna × k. Si el buffer
 * no fuera múltiplo de k, RenderPixelatedPass trunca la resolución y estira la
 * imagen: aparecen columnas de dos anchos. El sobrante (menos de k px) se recorta.
 *
 * Las dimensiones son pares: así el centro de la pantalla cae sobre un borde de
 * píxel y un sprite de ancho par centrado en el foco queda alineado a la grilla.
 */
export function computePixelGrid(
  deviceWidth: number,
  deviceHeight: number,
  targetInternalHeight: number,
): PixelGrid {
  const scale = Math.max(1, Math.round(Math.min(deviceWidth, deviceHeight) / targetInternalHeight));
  const visibleWidth = Math.max(2, ceilEven(deviceWidth / scale));
  const visibleHeight = Math.max(2, ceilEven(deviceHeight / scale));
  const internalWidth = visibleWidth + GRID_MARGIN * 2;
  const internalHeight = visibleHeight + GRID_MARGIN * 2;
  return {
    deviceWidth,
    deviceHeight,
    scale,
    margin: GRID_MARGIN,
    visibleWidth,
    visibleHeight,
    internalWidth,
    internalHeight,
    bufferWidth: internalWidth * scale,
    bufferHeight: internalHeight * scale,
  };
}

/** Campos internos de RenderPixelatedPass en three 0.186 (los tipos todavía los nombran sin guion bajo). */
interface PixelPassInternals {
  _beautyRenderTarget?: WebGLRenderTarget;
  _fsQuad?: { material: ShaderMaterial; render(renderer: WebGLRenderer): void };
}

/**
 * La pasada de normales solo sirve para los contornos: el shader lee las normales con
 * normalEdgeStrength > 0 y la profundidad con depthEdgeStrength > 0. Con los dos en 0 (lo
 * normal en el juego) dibujar la escena otra vez con MeshNormalMaterial es trabajo tirado:
 * este pass la saltea. Con contornos, o si three cambia sus campos internos, hace lo de siempre.
 */
class LeanPixelatedPass extends RenderPixelatedPass {
  override render(renderer: WebGLRenderer, writeBuffer: WebGLRenderTarget, readBuffer: WebGLRenderTarget, deltaTime: number, maskActive: boolean) {
    const { _beautyRenderTarget: beauty, _fsQuad: quad } = this as unknown as PixelPassInternals;
    const uniforms = quad?.material.uniforms;
    const edges = (this.normalEdgeStrength ?? 0) > 0 || (this.depthEdgeStrength ?? 0) > 0;
    const normal = uniforms?.['normalEdgeStrength'];
    const depth = uniforms?.['depthEdgeStrength'];
    const diffuse = uniforms?.['tDiffuse'];
    if (edges || !beauty || !quad || !normal || !depth || !diffuse) {
      super.render(renderer, writeBuffer, readBuffer, deltaTime, maskActive);
      return;
    }
    normal.value = 0;
    depth.value = 0;
    renderer.setRenderTarget(beauty);
    renderer.render(this.scene, this.camera);
    diffuse.value = beauty.texture;
    const depthTexture = uniforms['tDepth'];
    if (depthTexture) depthTexture.value = beauty.depthTexture;
    if (this.renderToScreen) {
      renderer.setRenderTarget(null);
    } else {
      renderer.setRenderTarget(writeBuffer);
      if (this.clear) renderer.clear();
    }
    quad.render(renderer);
  }
}

export class PixelPipeline {
  readonly composer: EffectComposer;
  readonly pixelPass: RenderPixelatedPass;
  private readonly outputPass = new OutputPass();

  constructor(renderer: WebGLRenderer, scene: Scene, camera: Camera) {
    // Los buffers del composer solo copian la imagen final a resolución completa:
    // sin depth buffer ahorran VRAM (en 4K son más de 100 MB).
    const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false });
    this.composer = new EffectComposer(renderer, target);
    this.composer.setPixelRatio(1);

    this.pixelPass = new LeanPixelatedPass(1, scene, camera);
    // Se apagan después de construir: three hace `options.normalEdgeStrength || 0.3`
    // y un 0 en las opciones no los apaga. Apagados por defecto porque la pasada de
    // normales usa MeshNormalMaterial, que ignora alphaTest y marcaría el rectángulo
    // completo de cada sprite.
    this.pixelPass.normalEdgeStrength = 0;
    this.pixelPass.depthEdgeStrength = 0;
    keepAlphaOnEdges(this.pixelPass);

    this.composer.addPass(this.pixelPass);
    this.composer.addPass(this.outputPass);
  }

  resize(grid: PixelGrid) {
    // pixelSize antes de setSize: los render targets se dimensionan una sola vez.
    this.pixelPass.pixelSize = grid.scale;
    this.composer.setSize(grid.bufferWidth, grid.bufferHeight);
  }

  render(deltaTime: number) {
    this.composer.render(deltaTime);
  }

  dispose() {
    this.pixelPass.dispose();
    this.outputPass.dispose();
    this.composer.dispose();
  }
}

/**
 * El shader del pass multiplica también el alpha en los bordes (`texel * Strength`).
 * Con el canvas transparente eso deja un premultiplicado inválido: halos claros o
 * agujeros contra el cielo CSS. Se corrige solo esa línea del shader oficial.
 */
function keepAlphaOnEdges(pass: RenderPixelatedPass) {
  const material = pass.pixelatedMaterial;
  const patched = material.fragmentShader.replace(
    'gl_FragColor = texel * Strength;',
    'gl_FragColor = vec4( texel.rgb * Strength, texel.a );',
  );
  if (patched === material.fragmentShader) {
    console.warn('[vice-aires] RenderPixelatedPass cambió: no se pudo corregir el alpha de los contornos');
    return;
  }
  material.fragmentShader = patched;
  material.needsUpdate = true;
}

export interface BlockUniformity {
  blocks: number;
  uniformBlocks: number;
  ratio: number;
}

/** Cuántos bloques k×k del buffer RGBA son de un único color. */
export function measureBlockUniformity(pixels: Uint8Array, grid: PixelGrid): BlockUniformity {
  const { bufferWidth: w, bufferHeight: h, scale: k } = grid;
  let blocks = 0;
  let uniformBlocks = 0;

  const isUniform = (bx: number, by: number) => {
    const base = (by * w + bx) * 4;
    for (let y = by; y < by + k; y++) {
      for (let x = bx; x < bx + k; x++) {
        const i = (y * w + x) * 4;
        if (
          pixels[i] !== pixels[base] ||
          pixels[i + 1] !== pixels[base + 1] ||
          pixels[i + 2] !== pixels[base + 2] ||
          pixels[i + 3] !== pixels[base + 3]
        ) {
          return false;
        }
      }
    }
    return true;
  };

  for (let by = 0; by < h; by += k) {
    for (let bx = 0; bx < w; bx += k) {
      blocks++;
      if (isUniform(bx, by)) uniformBlocks++;
    }
  }
  return { blocks, uniformBlocks, ratio: blocks ? uniformBlocks / blocks : 0 };
}
