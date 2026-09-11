import GUI from 'lil-gui';
import type { StyleTest } from '@/game/world/style-test';
import type { GameStore } from '@/game/state/store';
import type { ContenidoData } from '@/lib/contenido';
import type { Engine, PixelReport } from './engine';

declare global {
  interface Window {
    /** Acceso de inspección solo con el panel de debug activo. */
    __viceAires?: {
      engine: Engine;
      test: StyleTest;
      store: GameStore;
      contenido: ContenidoData;
      verifyPixels: () => PixelReport;
    };
  }
}

export interface DebugPanel {
  destroy(): void;
}

export function createDebugPanel(
  engine: Engine,
  test: StyleTest,
  data: ContenidoData,
  store: GameStore,
): DebugPanel {
  const s = test.settings;
  const gui = new GUI({ title: 'Vice Aires · debug', width: 320 });

  const info = {
    resolucion: '',
    escala: '',
    snap: '',
    jugador: '',
    zona: '',
    fps: '',
    frame: '',
    drawCalls: '',
    contenido: `${data.proyectos.length} proyectos · ${data.experiencia.length} experiencia`,
    reglas: '',
    verificacion: 'sin correr',
  };
  const readout = (folder: GUI, key: keyof typeof info, name: string) =>
    folder.add(info, key).name(name).disable().listen();

  const applyRender = () => test.applyRender();
  const applyCamera = () => test.applyCamera();
  const applyLight = () => test.applyLight();
  const applyFog = () => test.applyFog();
  const applyPalms = () => test.applyPalms();

  const render = gui.addFolder('Render');
  render.add(s.render, 'internalHeight', [180, 216, 270, 360]).name('altura interna').onChange(applyRender);
  readout(render, 'resolucion', 'resolución interna');
  readout(render, 'escala', 'escala');
  render.add(s.render, 'pixelated').name('pixelado').onChange(applyRender);
  render.add(s.render, 'normalEdge', 0, 2, 0.05).name('contorno normales').onChange(applyRender);
  render.add(s.render, 'depthEdge', 0, 1, 0.05).name('contorno profundidad').onChange(applyRender);

  const camera = gui.addFolder('Cámara');
  camera
    .add(s.camera, 'mode', { 'seguir jugador': 'seguir', paneo: 'paneo', órbita: 'orbita', quieta: 'quieta' })
    .name('modo')
    .onChange(applyCamera);
  camera.add(s.camera, 'speed', 0, 4, 0.05).name('velocidad');
  camera.add(s.camera, 'snap').name('snap a píxel').onChange(applyCamera);
  readout(camera, 'snap', 'desalineación máx.');

  const applyPlayer = () => test.applyPlayer();
  const player = gui.addFolder('Jugador');
  player.add(s.player, 'speed', 1, 12, 0.1).name('velocidad').onChange(applyPlayer);
  player.add(s.player, 'stride', 0.2, 1.5, 0.05).name('distancia por frame').onChange(applyPlayer);
  player.add(s.player, 'showCollision').name('ver colisiones').onChange(applyPlayer);
  player.add(s.player, 'subpixel').name('scroll subpíxel').onChange(applyPlayer);
  player.add(s.player, 'depthBias', 0, 1.5, 0.05).name('sesgo de profundidad').onChange(applyPlayer);
  player.addColor(s.player, 'skin').name('piel').onChange(applyPlayer);
  player.addColor(s.player, 'shirt').name('remera').onChange(applyPlayer);
  player.addColor(s.player, 'hair').name('pelo').onChange(applyPlayer);
  readout(player, 'jugador', 'posición');
  player.add({ volver: () => test.resetPlayer() }, 'volver').name('Volver al centro');

  const zones = gui.addFolder('Zonas');
  zones.add(s.zones, 'showMarkers').name('marcadores').onChange(() => test.applyZones());
  readout(zones, 'zona', 'cercana / abierta');

  const light = gui.addFolder('Luz');
  light.add(s.light, 'elevation', 2, 70, 0.5).name('elevación °').onChange(applyLight);
  light.add(s.light, 'azimuth', -180, 180, 1).name('azimut °').onChange(applyLight);
  light.add(s.light, 'intensity', 0, 20, 0.1).name('intensidad sol').onChange(applyLight);
  light.addColor(s.light, 'color').name('color sol').onChange(applyLight);
  light.add(s.light, 'fillIntensity', 0, 4, 0.05).name('intensidad hemisf.').onChange(applyLight);
  light.addColor(s.light, 'fillSky').name('hemisf. cielo').onChange(applyLight);
  light.addColor(s.light, 'fillGround').name('hemisf. suelo').onChange(applyLight);
  light.add(s.light, 'shadows', ['suave', 'dura']).name('sombras').onChange(applyLight);

  const fog = gui.addFolder('Fog');
  fog.add(s.fog, 'enabled').name('activo').onChange(applyFog);
  fog.add(s.fog, 'near', -30, 40, 0.5).name('inicio (desde foco)').onChange(applyFog);
  fog.add(s.fog, 'far', -10, 80, 0.5).name('fin (desde foco)').onChange(applyFog);
  fog.addColor(s.fog, 'color').name('color').onChange(applyFog);

  const palms = gui.addFolder('Palmeras');
  palms.add(s.palms, 'rotation', 0, 90, 1).name('giro del cruce °').onChange(applyPalms);
  palms.add(s.palms, 'upNormals').name('normales hacia arriba').onChange(applyPalms);

  const checks = gui.addFolder('Verificación');
  readout(checks, 'fps', 'fps');
  readout(checks, 'frame', 'frame');
  readout(checks, 'drawCalls', 'draw calls');
  readout(checks, 'contenido', 'contenido');
  readout(checks, 'reglas', 'reglas de render');
  readout(checks, 'verificacion', 'píxeles');
  checks
    .add(
      {
        verificar: () => {
          const report = engine.verifyPixels();
          const pct = (report.ratio * 100).toFixed(2);
          info.verificacion = `${pct}% uniformes · ${report.displayMatchesBuffer ? '1:1' : 'REESCALADO'}`;
          console.info('[vice-aires] verificación de píxeles', report);
        },
      },
      'verificar',
    )
    .name('Verificar píxeles');
  checks
    .add(
      {
        copiar: () => {
          const json = JSON.stringify(s, null, 2);
          console.info('[vice-aires] valores actuales\n' + json);
          navigator.clipboard.writeText(json).catch(() => {
            // Sin permiso de portapapeles: los valores quedan en la consola.
          });
        },
      },
      'copiar',
    )
    .name('Copiar valores');

  const problems = engine.checkRenderRules();
  info.reglas = problems.length ? `${problems.length} problemas (consola)` : 'OK';
  if (problems.length) console.error('[vice-aires] reglas de render', problems);

  const refresh = () => {
    const g = engine.grid;
    info.resolucion = `${g.visibleWidth}×${g.visibleHeight} (+${g.margin} de margen)`;
    const player = test.player;
    const cell = test.collision.cellAt(player.position.x, player.position.z);
    info.jugador = `${player.position.x.toFixed(2)}, ${player.position.z.toFixed(2)} · celda ${cell.col},${cell.row} · ${player.facing} ${player.frame}`;
    const state = store.getState();
    info.zona = `${state.zonaCercana ?? '—'} / ${state.zonaAbierta ?? '—'}`;
    info.escala = `${g.scale}× · buffer ${g.bufferWidth}×${g.bufferHeight}`;
    info.snap = `${engine.stats.gridError.toFixed(4)} px`;
    info.fps = engine.stats.fps.toFixed(0);
    info.frame = `${engine.stats.frameMs.toFixed(2)} ms CPU`;
    info.drawCalls = `${engine.stats.drawCalls} · ${engine.stats.triangles} tris`;
  };
  refresh();
  const interval = window.setInterval(refresh, 250);

  window.__viceAires = { engine, test, store, contenido: data, verifyPixels: () => engine.verifyPixels() };

  return {
    destroy() {
      window.clearInterval(interval);
      gui.destroy();
      delete window.__viceAires;
    },
  };
}
