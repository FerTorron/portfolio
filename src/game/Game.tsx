import { useEffect, useRef, useState } from 'react';
import type { ContenidoData } from '@/lib/contenido';
import { UBICACIONES } from '@/lib/ubicaciones';
import { GameAudio } from './audio/audio';
import { Radio } from './audio/radio';
import type { DebugPanel } from './core/debug';
import { CAMERA_YAW } from './core/camera';
import { Engine } from './core/engine';
import { KeyboardInput, type Axis } from './core/input';
import { readPalette } from './core/palette';
import HUD from './hud/HUD';
import LoadingScreen from './hud/LoadingScreen';
import type { PlayerTracker } from './hud/Minimap';
import MobileGate, { prefiereLectura } from './hud/MobileGate';
import { createGameStore, estiloDe, type Personaje } from './state/store';
import { City } from './world/city/city';
import { DayClock } from './world/day-clock';
import { Weather } from './world/weather';
import { periodAt, skyGradient, type Daylight } from './world/daylight';
import type { Postal } from './hud/PhotoMode';
import { composePostcard } from './hud/postcard';
import type { MinimapData } from './world/minimap';
import type { GameScene } from './world/scene';
import { StyleTest } from './world/style-test';

interface Props {
  data: ContenidoData;
}

const debugEnabled = () =>
  import.meta.env.DEV || new URLSearchParams(window.location.search).has('debug');

/** `?escena=prueba` carga la escena controlada de los Hitos 0 a 2 (la usan las verificaciones). */
const createScene = (engine: Engine): GameScene =>
  new URLSearchParams(window.location.search).get('escena') === 'prueba' ? new StyleTest(engine) : new City(engine);

const STILL: Axis = { x: 0, y: 0 };

export default function Game({ data }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [store] = useState(() => createGameStore());
  const [tracker] = useState<PlayerTracker>(() => ({ x: 0, z: 0, yaw: CAMERA_YAW }));
  const [touchAxis] = useState<Axis>(() => ({ x: 0, y: 0 }));
  const [clock] = useState(() => new DayClock());
  const [weather] = useState(() => new Weather());
  const [hasDaylight, setHasDaylight] = useState(false);
  const skyRef = useRef<HTMLDivElement>(null);
  const [minimap, setMinimap] = useState<MinimapData | null>(null);
  const [modo, setModo] = useState<'eligiendo' | 'jugando'>(() => (prefiereLectura() ? 'eligiendo' : 'jugando'));
  const [listo, setListo] = useState(false);
  const [failed, setFailed] = useState(false);
  const interactRef = useRef<() => void>(() => {});
  const rotateRef = useRef<(direction: 1 | -1) => void>(() => {});
  const captureRef = useRef<() => Postal | null>(() => null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || modo !== 'jugando') return;

    const boot = (): (() => void) | undefined => {
      let engine: Engine | undefined;
      let scene: GameScene;
      try {
        engine = new Engine(host);
        scene = createScene(engine);
      } catch (error) {
        // Sin WebGL (GPU bloqueada, aceleración desactivada) o escena rota: se libera lo
        // que se haya creado y se ofrece la versión lectura.
        console.error('[vice-aires] no se pudo iniciar el juego', error);
        engine?.dispose();
        setFailed(true);
        return undefined;
      }

      const running = engine;
      const palette = readPalette();
      const applyPersonaje = (personaje: Personaje) => {
        const player = scene.settings.player;
        player.skin = palette[personaje.skin];
        player.shirt = palette[personaje.shirt];
        player.hair = palette[personaje.hair];
        player.pants = palette[personaje.pants];
        scene.applyPlayer();
        scene.setPlayerStyle(estiloDe(personaje));
      };
      applyPersonaje(store.getState().personaje);
      tracker.x = scene.player.position.x;
      tracker.z = scene.player.position.z;
      setMinimap(scene.minimap ?? null);

      // Ciclo de día: la luz sigue al reloj del juego (hora local, movible desde el HUD).
      setHasDaylight(scene.setTimeOfDay !== undefined);
      let lastHours = Number.NaN;
      let lastSky: Daylight['sky'] | null = null;
      const applyTime = () => {
        if (!scene.setTimeOfDay) return;
        const hours = clock.hours();
        // Cada 30 segundos del reloj del juego: la luz cambia de a poco y no se recalcula en cada frame.
        if (!Number.isNaN(lastHours) && Math.abs(hours - lastHours) < 1 / 120) return;
        lastHours = hours;
        const day = scene.setTimeOfDay(hours);
        lastSky = day.sky;
        if (skyRef.current) skyRef.current.style.background = skyGradient(day.sky);
      };
      applyTime();
      if (debugEnabled()) Object.assign(window, { __viceAiresClock: clock, __viceAiresWeather: weather });

      let audio: GameAudio | null = null;
      try {
        audio = new GameAudio(!store.getState().sonido);
      } catch (error) {
        console.warn('[vice-aires] el juego sigue sin sonido', error);
      }

      const input = new KeyboardInput();
      // Ruedita del mouse: aleja o acerca la cámara de a una escala entera. Los trackpads
      // mandan muchos deltas chicos: se acumulan hasta un paso.
      let wheel = 0;
      const onWheel = (event: WheelEvent) => {
        event.preventDefault();
        wheel += event.deltaY;
        if (Math.abs(wheel) < 80) return;
        running.zoomBy(wheel > 0 ? 1 : -1);
        wheel = 0;
      };
      host.addEventListener('wheel', onWheel, { passive: false });
      let lastFrame = 0;
      let lastClockMinutes = clock.minutes();
      let fastForward = 0;
      running.onUpdate = (dt) => {
        // El joystick táctil manda mientras se usa; con un overlay abierto nadie camina.
        const touching = touchAxis.x !== 0 || touchAxis.y !== 0;
        const axis = !input.enabled ? STILL : touching ? touchAxis : input.axis();
        applyTime();
        // Con el reloj acelerado la ciudad también se apura; mover la hora de golpe hace un
        // avance rápido corto (un segundo por hora saltada, hasta tres).
        if (scene.setTimeOfDay) {
          const minutes = clock.minutes();
          let jump = minutes - lastClockMinutes - (dt * clock.speed) / 60;
          if (jump > 720) jump -= 1440;
          if (jump < -720) jump += 1440;
          lastClockMinutes = minutes;
          if (Math.abs(jump) > 2) fastForward = Math.min(3, fastForward + Math.abs(jump) / 60);
          fastForward = Math.max(0, fastForward - dt);
          const byClock = clock.speed >= 720 ? 6 : clock.speed >= 60 ? 3 : 1;
          scene.worldTimeScale = fastForward > 0 ? Math.max(byClock, 8) : byClock;
        }
        weather.update(dt);
        scene.setWeather?.(weather.intensity);
        audio?.setRain(scene.setWeather ? weather.intensity : 0);
        const levels = scene.ambience?.();
        if (levels) audio?.setAmbience(levels);
        scene.update(dt, axis);
        const { x, z } = scene.player.position;
        tracker.x = x;
        tracker.z = z;
        tracker.yaw = running.iso.yawDeg;
        // El store solo notifica si la zona cambió: React no se entera de cada frame.
        store.getState().setZonaCercana(scene.zones.update(x, z)?.ubicacion ?? null);

        // Un paso en cada apoyo de la caminata (frames 1 y 3 de 4).
        const frame = scene.player.frame;
        if (frame !== lastFrame && (frame === 1 || frame === 3)) audio?.play('paso');
        lastFrame = frame;
        // Autos que pasan cerca y bocinas, con volumen por distancia y de qué lado suenan.
        for (const sound of scene.consumeStreetSounds?.() ?? []) audio?.playStreet(sound);
      };

      // E (o el botón táctil) abre la zona cercana o cierra la que está abierta.
      const interact = () => {
        const state = store.getState();
        if (state.selectorAbierto || state.mapaAbierto || state.modoFoto) return;
        if (state.zonaAbierta) state.cerrarZona();
        else if (state.zonaCercana) state.abrirZona(state.zonaCercana);
      };
      input.onInteract = interact;
      interactRef.current = interact;
      // R (o el botón Girar) gira la vista 90°, siempre hacia el mismo lado; con un overlay abierto no.
      const rotate = (direction: 1 | -1) => {
        const state = store.getState();
        if (state.zonaAbierta || state.selectorAbierto || state.mapaAbierto) return;
        scene.rotateView(direction);
        audio?.play('girar');
      };
      rotateRef.current = rotate;
      // Postal del modo foto: la vista actual con cielo, marco, hora, momento del día y clima.
      captureRef.current = () => {
        audio?.play('foto');
        const minutes = clock.minutes();
        const hora = `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(Math.floor(minutes % 60)).padStart(2, '0')}`;
        const detalle = [hora, periodAt(minutes / 60), weather.clima === 'lluvia' && scene.setWeather ? 'con lluvia' : ''].filter(Boolean).join(' · ');
        return { canvas: composePostcard(running.capture(), lastSky, palette, detalle), hora };
      };
      // Radio con emisoras reales: el ambiente baja mientras suena.
      const radio = new Radio((signal) => store.getState().setRadioEstado(signal));
      radio.setMuted(!store.getState().sonido);
      input.onShortcut = (shortcut) => {
        const state = store.getState();
        if (shortcut === 'KeyF') {
          if (state.modoFoto) state.cerrarFoto();
          else state.abrirFoto();
        } else if (shortcut === 'KeyR') {
          rotate(1);
        } else if (shortcut === 'KeyN') {
          state.cambiarRadio();
        } else if (shortcut === 'KeyM') {
          if (state.mapaAbierto) state.cerrarMapa();
          else if (scene.minimap) state.abrirMapa();
        } else if (state.selectorAbierto) {
          state.cerrarSelector();
        } else {
          state.abrirSelector();
        }
      };

      const unsubscribe = store.subscribe((state, previous) => {
        // Con un overlay abierto el jugador no se mueve y las teclas quedan para el overlay.
        input.enabled = state.zonaAbierta === null && !state.selectorAbierto && !state.mapaAbierto;
        if (state.personaje !== previous.personaje) applyPersonaje(state.personaje);
        if (state.sonido !== previous.sonido) {
          audio?.setMuted(!state.sonido);
          radio.setMuted(!state.sonido);
        }
        if (state.radio !== previous.radio) radio.tune(state.radio);
        if (state.radioEstado !== previous.radioEstado) audio?.setRadio(state.radioEstado === 'sonando');
        // En modo foto no se ven las flechas ni los círculos de las zonas.
        if (state.modoFoto !== previous.modoFoto) scene.markers.setVisible(!state.modoFoto && scene.settings.zones.showMarkers);
        // Llegar al destino marcado en el mapa lo borra.
        if (state.destino && state.zonaCercana === state.destino) state.setDestino(null);

        const overlayCambio =
          state.zonaAbierta !== previous.zonaAbierta ||
          state.selectorAbierto !== previous.selectorAbierto ||
          state.mapaAbierto !== previous.mapaAbierto ||
          state.modoFoto !== previous.modoFoto;
        if (state.visitadas.length > previous.visitadas.length) {
          audio?.play(state.visitadas.length === UBICACIONES.length ? 'respetoTotal' : 'respeto');
        } else if (overlayCambio) {
          audio?.play(state.zonaAbierta || state.selectorAbierto || state.mapaAbierto || state.modoFoto ? 'abrir' : 'cerrar');
        } else if (state.zonaCercana && state.zonaCercana !== previous.zonaCercana) {
          audio?.play('zona');
        }
      });
      running.start();
      // La pantalla de carga se va cuando ya hay un frame dibujado debajo.
      const readyFrame = requestAnimationFrame(() => setListo(true));

      let disposed = false;
      let panel: DebugPanel | undefined;
      if (debugEnabled()) {
        // lil-gui queda en un chunk aparte: no pesa en producción sin ?debug.
        import('./core/debug')
          .then(({ createDebugPanel }) => {
            if (!disposed) panel = createDebugPanel(running, scene, data, store);
          })
          .catch((error: unknown) => console.warn('[vice-aires] no se pudo cargar el panel de debug', error));
      }

      return () => {
        disposed = true;
        cancelAnimationFrame(readyFrame);
        unsubscribe();
        panel?.destroy();
        input.dispose();
        host.removeEventListener('wheel', onWheel);
        interactRef.current = () => {};
        rotateRef.current = () => {};
        captureRef.current = () => null;
        radio.dispose();
        store.getState().apagarRadio();
        audio?.dispose();
        scene.dispose?.();
        running.dispose();
        setMinimap(null);
        setHasDaylight(false);
        if (skyRef.current) skyRef.current.style.background = '';
        setListo(false);
        store.getState().cerrarZona();
        store.getState().cerrarSelector();
        store.getState().cerrarMapa();
        store.getState().cerrarFoto();
        store.getState().setZonaCercana(null);
      };
    };

    // Armar la ciudad bloquea el hilo un momento: se espera a que la pantalla de carga
    // llegue a pintarse antes de empezar.
    let teardown: (() => void) | undefined;
    let cancelled = false;
    let raf = requestAnimationFrame(() => {
      raf = requestAnimationFrame(() => {
        if (!cancelled) teardown = boot();
      });
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      teardown?.();
    };
  }, [clock, data, modo, store, touchAxis, tracker, weather]);

  if (failed) {
    return (
      <div className="sky-sunset fixed inset-0 grid place-content-center gap-4 p-8 text-center text-night">
        <p className="font-display text-4xl uppercase">Vice Aires no pudo arrancar</p>
        <p>Tu navegador no tiene WebGL disponible.</p>
        <a href="/" className="font-mono underline underline-offset-4">
          Ir a la versión lectura
        </a>
      </div>
    );
  }

  if (modo === 'eligiendo') return <MobileGate onJugar={() => setModo('jugando')} />;

  return (
    <div className="fixed inset-0 overflow-hidden">
      {/* El cielo no es geometría: el canvas es transparente y deja ver este degradé. */}
      <div ref={skyRef} className="sky-sunset absolute inset-0" aria-hidden="true" />
      <div ref={hostRef} className="absolute inset-0 touch-none" />
      <HUD
        store={store}
        contenido={data}
        minimap={minimap}
        tracker={tracker}
        touchAxis={touchAxis}
        clock={hasDaylight ? clock : null}
        weather={weather}
        onInteract={() => interactRef.current()}
        onRotate={(direction) => rotateRef.current(direction)}
        onCapture={() => captureRef.current()}
      />
      <LoadingScreen visible={!listo} />
    </div>
  );
}
