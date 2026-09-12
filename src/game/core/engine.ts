import * as THREE from 'three';
import { IsoCamera } from './camera';
import { Loop } from './loop';
import {
  PixelPipeline,
  computePixelGrid,
  measureBlockUniformity,
  type BlockUniformity,
  type PixelGrid,
} from './pixelation';
import { collectTextures, isPixelTexture } from './texture';

export const SHADOW_MAP_SIZE = 2048;

export interface FrameStats {
  fps: number;
  frameMs: number;
  drawCalls: number;
  triangles: number;
  /** Máxima desalineación de la cámara en la última ventana, en píxeles internos. */
  gridError: number;
}

export interface PixelReport extends PixelGrid, BlockUniformity {
  pixelated: boolean;
  devicePixelRatio: number;
  /** Tamaño en pantalla del canvas convertido a píxeles físicos. */
  displayWidth: number;
  displayHeight: number;
  /** El navegador muestra el buffer 1:1, sin reescalar. */
  displayMatchesBuffer: boolean;
  /** El canvas cubre todo el contenedor (no queda una franja sin render). */
  coversHost: boolean;
  /** El canvas empieza en un píxel físico entero (sin reescalado por posición fraccionaria). */
  displayAligned: boolean;
}

const isDevicePixel = (value: number) => Math.abs(value - Math.round(value)) < 0.02;

/** Cuánto más alto que el objetivo se puede ver alejando la cámara. */
const MAX_ZOOM_OUT = 2;

export class Engine {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly iso = new IsoCamera();
  readonly pipeline: PixelPipeline;
  readonly stats: FrameStats = { fps: 0, frameMs: 0, drawCalls: 0, triangles: 0, gridError: 0 };
  grid: PixelGrid;
  pixelated = true;
  /** Desplaza la imagen la fracción de píxel que la cámara redondeó (ver applySubpixelShift). */
  subpixel = false;
  /** Modo liviano: la escena apagó las sombras a propósito (no cuenta como falla de las reglas). */
  liviano = false;
  private appliedShift = '';
  onUpdate: ((deltaSeconds: number, timeSeconds: number) => void) | null = null;

  private targetInternalHeight: number;
  /** Positivo aleja (escala más chica), negativo acerca. Ver zoomBy. */
  private zoomSteps = 0;
  private deviceWidth = 1;
  private deviceHeight = 1;
  private readonly loop = new Loop((dt, t) => this.frame(dt, t));
  private readonly resizeObserver: ResizeObserver;
  private dprQuery: MediaQueryList | null = null;
  private readonly window = { frames: 0, elapsed: 0, cpuMs: 0, gridError: 0 };

  constructor(
    private readonly host: HTMLElement,
    targetInternalHeight = 270,
  ) {
    this.targetInternalHeight = targetInternalHeight;

    const renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: false,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(1);
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    // El composer renderiza la escena dos veces por frame (color y normales): el
    // shadow map se regenera una sola vez, desde renderNow().
    renderer.shadowMap.autoUpdate = false;
    // Con varias pasadas por frame, el conteo se reinicia a mano una vez por frame.
    renderer.info.autoReset = false;
    this.renderer = renderer;

    const canvas = renderer.domElement;
    Object.assign(canvas.style, {
      position: 'absolute',
      left: '0',
      top: '0',
      display: 'block',
      imageRendering: 'pixelated',
    });
    host.appendChild(canvas);

    // Sin fondo: el cielo es el degradé CSS detrás del canvas.
    this.scene.background = null;
    this.pipeline = new PixelPipeline(renderer, this.scene, this.iso.camera);
    this.grid = computePixelGrid(1, 1, targetInternalHeight);

    this.resizeObserver = new ResizeObserver((entries) => this.handleResize(entries));
    try {
      this.resizeObserver.observe(host, { box: 'device-pixel-content-box' });
    } catch {
      this.resizeObserver.observe(host);
    }
    const dpr = window.devicePixelRatio || 1;
    this.setDeviceSize(Math.round(host.clientWidth * dpr), Math.round(host.clientHeight * dpr));
    this.watchDevicePixelRatio();
  }

  start() {
    this.loop.start();
  }

  setTargetInternalHeight(height: number) {
    this.targetInternalHeight = height;
    this.applySize();
  }

  /** Renderiza un frame sin avanzar la simulación. */
  renderNow() {
    this.iso.update();
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.info.reset();
    if (this.pixelated) {
      this.pipeline.render(0);
    } else {
      this.renderer.setRenderTarget(null);
      this.renderer.render(this.scene, this.iso.camera);
    }
    this.applySubpixelShift();
  }

  /**
   * Dibuja un frame y copia lo visible a un canvas de píxeles internos (uno por
   * bloque k×k): la base de las postales del modo foto. Se lee en la misma tarea que
   * el render, antes de que el navegador presente el buffer.
   */
  capture(): HTMLCanvasElement {
    this.renderNow();
    const { margin, scale, visibleWidth, visibleHeight } = this.grid;
    const out = document.createElement('canvas');
    out.width = visibleWidth;
    out.height = visibleHeight;
    const ctx = out.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D no disponible');
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.renderer.domElement, margin * scale, margin * scale, visibleWidth * scale, visibleHeight * scale, 0, 0, visibleWidth, visibleHeight);
    return out;
  }

  /** Lee el framebuffer recién dibujado y mide la coherencia del píxel (regla 1). */
  verifyPixels(): PixelReport {
    this.renderNow();
    const gl = this.renderer.getContext();
    const { bufferWidth: w, bufferHeight: h } = this.grid;
    const pixels = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);

    const dpr = window.devicePixelRatio || 1;
    const rect = this.renderer.domElement.getBoundingClientRect();
    const hostRect = this.host.getBoundingClientRect();
    const displayWidth = rect.width * dpr;
    const displayHeight = rect.height * dpr;
    return {
      ...this.grid,
      ...measureBlockUniformity(pixels, this.grid),
      pixelated: this.pixelated,
      devicePixelRatio: dpr,
      displayWidth,
      displayHeight,
      displayMatchesBuffer: Math.abs(displayWidth - w) < 0.5 && Math.abs(displayHeight - h) < 0.5,
      coversHost:
        rect.left <= hostRect.left + 0.5 &&
        rect.top <= hostRect.top + 0.5 &&
        rect.right >= hostRect.right - 0.5 &&
        rect.bottom >= hostRect.bottom - 0.5,
      displayAligned: isDevicePixel(rect.left * dpr) && isDevicePixel(rect.top * dpr),
    };
  }

  /** Devuelve las violaciones de las reglas de render de la escena actual. */
  checkRenderRules(): string[] {
    const problems: string[] = [];
    for (const [owner, texture] of collectTextures(this.scene)) {
      if (!isPixelTexture(texture)) problems.push(`Textura sin nearest o con mipmaps en "${owner}"`);
    }

    let directional = 0;
    let hemisphere = 0;
    let other = 0;
    this.scene.traverse((object) => {
      if (object instanceof THREE.DirectionalLight) {
        directional++;
        if ((!object.castShadow && !this.liviano) || object.shadow.mapSize.x !== SHADOW_MAP_SIZE) {
          problems.push(`La DirectionalLight debe proyectar sombra de ${SHADOW_MAP_SIZE}`);
        }
      } else if (object instanceof THREE.HemisphereLight) {
        hemisphere++;
      } else if (object instanceof THREE.Light) {
        other++;
      }
    });
    if (directional !== 1 || hemisphere !== 1 || other !== 0) {
      problems.push(
        `Luces: ${directional} direccionales, ${hemisphere} hemisféricas y ${other} otras (esperado 1, 1 y 0)`,
      );
    }
    return problems;
  }

  dispose() {
    this.loop.stop();
    this.resizeObserver.disconnect();
    this.dprQuery?.removeEventListener('change', this.handleDprChange);
    this.scene.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose();
        object.customDepthMaterial?.dispose();
        const materials: THREE.Material[] = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of materials) {
          for (const value of Object.values(material)) {
            if (value instanceof THREE.Texture) value.dispose();
          }
          material.dispose();
        }
      } else if (object instanceof THREE.Light) {
        object.dispose();
      }
    });
    this.pipeline.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }

  /**
   * Scroll subpíxel: la escena se renderiza con la cámara alineada a la grilla y el
   * canvas se corre en píxeles físicos enteros la fracción que se redondeó. Cada
   * píxel interno sigue ocupando k×k píxeles físicos. Costo conocido: lo que la
   * cámara sigue oscila hasta medio píxel interno alrededor del centro.
   */
  private applySubpixelShift() {
    const k = this.grid.scale;
    const dx = this.subpixel ? -Math.round(this.iso.subpixelOffset.x * k) : 0;
    const dy = this.subpixel ? Math.round(this.iso.subpixelOffset.y * k) : 0;
    const dpr = window.devicePixelRatio || 1;
    const transform = dx === 0 && dy === 0 ? '' : `translate(${dx / dpr}px, ${dy / dpr}px)`;
    if (transform !== this.appliedShift) {
      this.renderer.domElement.style.transform = transform;
      this.appliedShift = transform;
    }
  }

  private handleResize(entries: ResizeObserverEntry[]) {
    const entry = entries[0];
    if (!entry) return;
    const dpr = window.devicePixelRatio || 1;
    const estimatedWidth = Math.round(entry.contentRect.width * dpr);
    const estimatedHeight = Math.round(entry.contentRect.height * dpr);
    // devicePixelContentBoxSize es exacto al píxel, pero hay contextos (la emulación
    // de DPR de DevTools) donde devuelve píxeles CSS y el canvas no cubre la pantalla.
    // Si se aleja más de 1 px de la estimación, se descarta.
    const exact = entry.devicePixelContentBoxSize?.[0];
    const useExact =
      exact !== undefined &&
      Math.abs(exact.inlineSize - estimatedWidth) <= 1 &&
      Math.abs(exact.blockSize - estimatedHeight) <= 1;
    this.setDeviceSize(
      useExact ? exact.inlineSize : estimatedWidth,
      useExact ? exact.blockSize : estimatedHeight,
    );
  }

  private setDeviceSize(width: number, height: number) {
    this.deviceWidth = Math.max(1, width);
    this.deviceHeight = Math.max(1, height);
    this.applySize();
  }

  /**
   * Zoom con la ruedita: 1 aleja y -1 acerca, cambiando la escala entera de a uno.
   * Se puede alejar hasta ver el doble de alto que el objetivo y acercar un paso.
   */
  zoomBy(direction: 1 | -1) {
    this.zoomSteps += direction;
    this.applySize();
  }

  private applySize() {
    const base = computePixelGrid(this.deviceWidth, this.deviceHeight, this.targetInternalHeight);
    const shortSide = Math.min(this.deviceWidth, this.deviceHeight);
    const minScale = Math.max(1, Math.ceil(shortSide / (this.targetInternalHeight * MAX_ZOOM_OUT)));
    const scale = Math.min(base.scale + 1, Math.max(minScale, base.scale - this.zoomSteps));
    // Pasos de más contra un tope no se acumulan: el primer paso de vuelta ya cambia la vista.
    this.zoomSteps = base.scale - scale;
    const grid = scale === base.scale ? base : computePixelGrid(this.deviceWidth, this.deviceHeight, shortSide / scale);
    this.grid = grid;

    // El buffer se dimensiona en píxeles físicos exactos y el tamaño CSS sale de
    // dividir por el DPR: con escalados como 125% el navegador no reescala.
    const dpr = window.devicePixelRatio || 1;
    this.renderer.setSize(grid.bufferWidth, grid.bufferHeight, false);
    const style = this.renderer.domElement.style;
    style.width = `${grid.bufferWidth / dpr}px`;
    style.height = `${grid.bufferHeight / dpr}px`;
    // El margen de la grilla queda fuera de pantalla, repartido a ambos lados.
    style.left = `${(-grid.margin * grid.scale) / dpr}px`;
    style.top = `${(-grid.margin * grid.scale) / dpr}px`;

    this.pipeline.resize(grid);
    this.iso.setViewport(grid.internalWidth, grid.internalHeight);
    // Cambiar el tamaño del canvas borra el buffer: se redibuja en el acto para que
    // el navegador no pinte un frame vacío mientras se redimensiona la ventana.
    this.renderNow();
  }

  /**
   * Safari no observa device-pixel-content-box: al pasar la ventana a un monitor con
   * otro DPR sin cambiar el tamaño CSS, el ResizeObserver no avisa.
   */
  private watchDevicePixelRatio() {
    this.dprQuery?.removeEventListener('change', this.handleDprChange);
    this.dprQuery = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    this.dprQuery.addEventListener('change', this.handleDprChange);
  }

  private readonly handleDprChange = () => {
    const dpr = window.devicePixelRatio || 1;
    this.setDeviceSize(Math.round(this.host.clientWidth * dpr), Math.round(this.host.clientHeight * dpr));
    this.watchDevicePixelRatio();
  };

  private frame(deltaSeconds: number, timeSeconds: number) {
    const start = performance.now();
    this.onUpdate?.(deltaSeconds, timeSeconds);
    this.renderNow();

    const w = this.window;
    w.frames++;
    w.elapsed += deltaSeconds;
    w.cpuMs += performance.now() - start;
    w.gridError = Math.max(w.gridError, this.iso.gridError());
    if (w.elapsed >= 0.5) {
      this.stats.fps = w.frames / w.elapsed;
      this.stats.frameMs = w.cpuMs / w.frames;
      this.stats.drawCalls = this.renderer.info.render.calls;
      this.stats.triangles = this.renderer.info.render.triangles;
      this.stats.gridError = w.gridError;
      w.frames = 0;
      w.elapsed = 0;
      w.cpuMs = 0;
      w.gridError = 0;
    }
  }
}
