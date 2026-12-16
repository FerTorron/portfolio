import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { ContenidoData } from '@/lib/contenido';
import { CV_URL } from '@/lib/perfil';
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
import MobileGate, { pedirHorizontal, prefiereLectura } from './hud/MobileGate';
import RotatePrompt from './hud/RotatePrompt';
import { createGameStore, estiloDe, type Personaje } from './state/store';
import { City } from './world/city/city';
import { DayClock } from './world/day-clock';
import { Weather } from './world/weather';
import { periodAt, skyGradient, type Daylight } from './world/daylight';
import { createSkyLayer } from './world/sky-layer';
import type { Postal } from './hud/PhotoMode';
import { composePostcard } from './hud/postcard';
import { VIAJE_CAMBIO_MS, VIAJE_MS, ordenRecorrido } from './hud/tour';
import { INTRO_IDS, mensajesDeTito } from './hud/phone/mensajes';
import { STICKERS } from './world/city/stickers';
import { transitById } from './world/city/transit';
import { ARMAS, WEAPONS, type Arma } from './world/city/weapons';

/** El primer mensaje de Tito llega a los segundos de empezar; los de bienvenida, espaciados. */
const FIRST_MESSAGE_SECONDS = 10;
const INTRO_EVERY = 45;
const PROGRESS_GAP = 6;
/** Si va a menos de estos cuadros por segundo dos ventanas seguidas, se prende el modo liviano. */
const SLOW_FPS = 40;
const SLOW_WINDOW_MS = 3000;
/** Lo primero que pasa al arrancar (compilar shaders, armar la ciudad) no cuenta. */
const SLOW_WARMUP_MS = 6000;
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

/** Altura a la que apunta el mouse: el pecho de la gente. */
const AIM_HEIGHT = 1.2;

/** Mira del modo Martín: una cruz de píxeles con el centro libre (punto caliente en el medio). */
const MIRA = (() => {
  const px = (x: number, y: number, w: number, h: number, c: string) => `<rect x='${x}' y='${y}' width='${w}' height='${h}' fill='${c}'/>`;
  const cruz = (c: string, o: number) =>
    px(10 - o, 2 - o, 4 + o * 2, 7 + o * 2, c) + px(10 - o, 15 - o, 4 + o * 2, 7 + o * 2, c) + px(2 - o, 10 - o, 7 + o * 2, 4 + o * 2, c) + px(15 - o, 10 - o, 7 + o * 2, 4 + o * 2, c);
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='24' height='24' shape-rendering='crispEdges'>${cruz('%231a0f2e', 1)}${cruz('%23ff6b8a', 0)}${px(11, 11, 2, 2, '%23ff6b8a')}</svg>`;
  return `url("data:image/svg+xml;utf8,${svg}") 12 12, crosshair`;
})();

export default function Game({ data }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [store] = useState(() => createGameStore());
  const [tracker] = useState<PlayerTracker>(() => ({ x: 0, z: 0, yaw: CAMERA_YAW }));
  const [touchAxis] = useState<Axis>(() => ({ x: 0, y: 0 }));
  const [clock] = useState(() => new DayClock());
  const [weather] = useState(() => new Weather());
  const [hasDaylight, setHasDaylight] = useState(false);
  const skyRef = useRef<HTMLDivElement>(null);
  const skyLayerRef = useRef<HTMLDivElement>(null);
  const [minimap, setMinimap] = useState<MinimapData | null>(null);
  const [modo, setModo] = useState<'eligiendo' | 'jugando'>(() => (prefiereLectura() ? 'eligiendo' : 'jugando'));
  const [listo, setListo] = useState(false);
  const [failed, setFailed] = useState(false);
  const interactRef = useRef<() => void>(() => {});
  const attackRef = useRef<() => void>(() => {});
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
      // Estrellas, luna y nubes donde se ve el cielo (bordes del mapa, cámara alejada).
      const skyLayer = skyLayerRef.current ? createSkyLayer(skyLayerRef.current, palette) : null;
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
      const applyLiviano = (on: boolean) => {
        scene.setLiviano?.(on);
        // Las nubes del cielo son un canvas del doble de la pantalla que se mueve: en liviano no van.
        if (skyLayerRef.current) skyLayerRef.current.hidden = on;
      };
      applyLiviano(store.getState().liviano);
      scene.setCollectedStickers?.(store.getState().figuritas);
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
        skyLayer?.setNight(day.night);
      };
      applyTime();
      if (debugEnabled()) Object.assign(window, { __viceAiresClock: clock, __viceAiresWeather: weather });

      // El sonido se sintetiza en el navegador (~0,4 s de CPU): se arma cuando la ciudad ya
      // está en pantalla, así no alarga la carga. Hasta entonces `audio` es null y todo lo
      // que suena usa `audio?.`; igual nada suena antes del primer toque o tecla.
      let audio: GameAudio | null = null;
      const crearAudio = () => {
        try {
          audio = new GameAudio(!store.getState().sonido);
          if (store.getState().radioEstado === 'sonando') audio.setRadio(true);
        } catch (error) {
          console.warn('[vice-aires] el juego sigue sin sonido', error);
        }
      };
      let audioTimer = 0;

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
      // Modo Martín: el mouse apunta y el clic tira (mantenido, con la AK).
      const mouse = { x: 0, y: 0, inside: false, held: false };
      const aimWorld = new THREE.Vector3();
      const aimPoint = () => {
        if (!mouse.inside) return null;
        const rect = running.renderer.domElement.getBoundingClientRect();
        const ndcX = ((mouse.x - rect.left) / rect.width) * 2 - 1;
        const ndcY = -(((mouse.y - rect.top) / rect.height) * 2 - 1);
        // A media altura del cuerpo: apuntarle a alguien es poner la mira sobre él.
        const point = running.iso.pointAt(ndcX, ndcY, AIM_HEIGHT, aimWorld);
        return point ? { x: point.x, z: point.z } : null;
      };
      const onPointerMove = (event: PointerEvent) => {
        if (event.pointerType !== 'mouse' && event.pointerType !== 'pen') return;
        mouse.x = event.clientX;
        mouse.y = event.clientY;
        mouse.inside = true;
      };
      const onPointerLeave = () => {
        mouse.inside = false;
        mouse.held = false;
      };
      const onPointerDown = (event: PointerEvent) => {
        if (event.button !== 0 || (event.pointerType !== 'mouse' && event.pointerType !== 'pen')) return;
        if (!store.getState().modoMartin) return;
        onPointerMove(event);
        mouse.held = true;
        attackRef.current();
      };
      const onPointerUp = () => {
        mouse.held = false;
      };
      host.addEventListener('pointermove', onPointerMove);
      host.addEventListener('pointerleave', onPointerLeave);
      host.addEventListener('pointerdown', onPointerDown);
      window.addEventListener('pointerup', onPointerUp);
      let lastFrame = 0;
      let lastClockMinutes = clock.minutes();
      let fastForward = 0;
      // Mensajes de Tito: cada tanto llega uno y el teléfono se asoma para mostrarlo.
      let messageClock = 0;
      let nextMessageCheck = FIRST_MESSAGE_SECONDS;
      let lastMessageAt = FIRST_MESSAGE_SECONDS - INTRO_EVERY;
      // Lentitud medida con el reloj real: el dt del loop viene recortado y en un equipo muy lento mentiría.
      const bootAt = performance.now();
      let lastFrameAt = bootAt;
      let slowWindowStart = bootAt;
      let slowFrames = 0;
      let slowWindows = 0;
      const watchSlowness = () => {
        const now = performance.now();
        // Una pausa larga (pestaña oculta, una alerta) no es lentitud: la ventana arranca de nuevo.
        const paused = now - lastFrameAt > 500;
        lastFrameAt = now;
        if (paused || now - bootAt < SLOW_WARMUP_MS) {
          slowWindowStart = now;
          slowFrames = 0;
          return;
        }
        slowFrames++;
        if (now - slowWindowStart < SLOW_WINDOW_MS) return;
        const fps = (slowFrames * 1000) / (now - slowWindowStart);
        slowWindows = fps < SLOW_FPS ? slowWindows + 1 : 0;
        slowWindowStart = now;
        slowFrames = 0;
        const s = store.getState();
        if (slowWindows >= 2 && !s.liviano && s.livianoElegido === null) s.livianoPorLentitud();
      };
      const deliverMessages = () => {
        const s = store.getState();
        const busy = s.viaje !== null || s.viajeAbierto || s.recorrido !== null || s.zonaAbierta !== null || s.mapaAbierto || s.selectorAbierto || s.modoFoto || s.dniAbierto;
        if (busy || s.llamada) return;
        const pendiente = mensajesDeTito({
          nombre: s.vecino?.nombre ?? null,
          visitadas: s.visitadas.length,
          lugares: data.lugares.length,
          figuritas: s.figuritas.length,
          totalFiguritas: STICKERS.length,
          postales: s.postales.length,
          modoMartin: s.codigos.includes('martin'),
          bajas: s.bajas,
        }).find((m) => !s.mensajes.some((d) => d.id === m.id));
        if (!pendiente || messageClock - lastMessageAt < (INTRO_IDS.has(pendiente.id) ? INTRO_EVERY : PROGRESS_GAP)) return;
        s.recibirMensaje(pendiente);
        lastMessageAt = messageClock;
      };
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
        store.getState().setTransporteCercano(scene.transitAt?.(x, z) ?? null);
        for (const id of scene.consumeStickers?.() ?? []) store.getState().agregarFigurita(id);

        // Un paso en cada apoyo de la caminata (frames 1 y 3 de 4).
        const frame = scene.player.frame;
        if (frame !== lastFrame && (frame === 1 || frame === 3)) audio?.play('paso');
        lastFrame = frame;
        messageClock += dt;
        if (messageClock >= nextMessageCheck) {
          nextMessageCheck = messageClock + 1;
          deliverMessages();
        }
        // Autos que pasan cerca y bocinas, con volumen por distancia y de qué lado suenan.
        for (const sound of scene.consumeStreetSounds?.() ?? []) audio?.playStreet(sound);
        // Modo Martín: la AK tira mientras se mantiene Espacio o el botón; y lo que pasó en la calle.
        if ((input.attacking || touchAxis.fire || mouse.held) && WEAPONS[store.getState().arma].auto) attack();
        const combat = scene.consumeCombat?.();
        if (combat) {
          if (combat.explosiones > 0) audio?.play('explosion');
          store.getState().sumarBajas(combat.bajas);
        }
        watchSlowness();
      };

      // E (o el botón táctil) abre la zona cercana o cierra la que está abierta; junto a una
      // parada o una boca de subte, abre el viaje.
      const interact = () => {
        const state = store.getState();
        if (state.selectorAbierto || state.mapaAbierto || state.modoFoto || state.telefonoAbierto || state.viajeAbierto || state.viaje || state.dniAbierto) return;
        if (state.zonaAbierta) state.cerrarZona();
        else if (state.zonaCercana) state.abrirZona(state.zonaCercana);
        else if (state.transporteCercano && state.recorrido === null) state.abrirViaje();
      };
      input.onInteract = interact;
      interactRef.current = interact;
      // Modo Martín: Espacio (o el botón Tirar) pega o tira con el arma; con un overlay abierto no.
      const attack = () => {
        const state = store.getState();
        if (!state.modoMartin) return;
        if (state.zonaAbierta || state.selectorAbierto || state.mapaAbierto || state.telefonoAbierto || state.viajeAbierto || state.viaje || state.dniAbierto || state.recorrido !== null) return;
        const sound = scene.attack?.(state.arma, aimPoint());
        if (sound) audio?.play(sound);
      };
      input.onAttack = attack;
      attackRef.current = attack;
      const applyModoMartin = (on: boolean, arma: Arma) => {
        input.attackEnabled = on;
        scene.setArma?.(on ? arma : null);
        // Con el modo, el mouse es una mira.
        host.style.cursor = on ? MIRA : '';
        if (!on) mouse.held = false;
      };
      applyModoMartin(store.getState().modoMartin, store.getState().arma);
      // R (o el botón Girar) gira la vista 90°, siempre hacia el mismo lado; con un overlay abierto no.
      const rotate = (direction: 1 | -1) => {
        const state = store.getState();
        if (state.zonaAbierta || state.selectorAbierto || state.mapaAbierto || state.telefonoAbierto || state.viajeAbierto || state.viaje || state.dniAbierto) return;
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
        } else if (shortcut === 'KeyT') {
          if (state.llamada) state.atenderLlamada();
          else if (state.telefonoAbierto) state.cerrarTelefono();
          else state.abrirTelefono();
        } else if (shortcut === 'KeyQ' || shortcut.startsWith('Digit')) {
          // Modo Martín: Q pasa a la siguiente arma y 1 a 4 eligen una.
          if (!state.modoMartin) return;
          const arma = shortcut === 'KeyQ' ? null : ARMAS[Number(shortcut.slice(5)) - 1];
          if (arma) state.elegirArma(arma);
          else state.cambiarArma();
        } else if (shortcut === 'KeyM') {
          if (state.mapaAbierto) state.cerrarMapa();
          else if (scene.minimap) state.abrirMapa();
        } else if (state.selectorAbierto) {
          state.cerrarSelector();
        } else {
          state.abrirSelector();
        }
      };

      // Viaje en colectivo o subte: a mitad de la transición (con la pantalla tapada) el
      // jugador aparece en la parada de destino.
      const tripTimers: number[] = [];
      const startTrip = (hasta: string) => {
        const destino = transitById(hasta);
        audio?.play(destino?.kind === 'subte' ? 'subte' : 'colectivo');
        tripTimers.push(
          window.setTimeout(() => {
            if (destino) scene.teleportPlayer(destino.x, destino.z);
          }, VIAJE_CAMBIO_MS),
          window.setTimeout(() => store.getState().terminarViaje(), VIAJE_MS),
        );
      };
      // Recorrido rápido: el jugador aparece parado en cada lugar, en el orden de las fichas.
      const tourOrder = ordenRecorrido(data);
      let ringTimer = 0;

      const unsubscribe = store.subscribe((state, previous) => {
        // Con un overlay abierto el jugador no se mueve y las teclas quedan para el overlay.
        input.enabled =
          state.zonaAbierta === null &&
          !state.selectorAbierto &&
          !state.mapaAbierto &&
          !state.telefonoAbierto &&
          !state.viajeAbierto &&
          state.viaje === null &&
          state.recorrido === null &&
          !state.dniAbierto;
        if (state.liviano !== previous.liviano) applyLiviano(state.liviano);
        if (state.modoMartin !== previous.modoMartin || state.arma !== previous.arma) {
          applyModoMartin(state.modoMartin, state.arma);
          if (state.modoMartin && state.arma !== previous.arma) audio?.play('girar');
        }
        if (state.modoMartin && !previous.modoMartin) audio?.play('modoMartin');
        // Sacar el DNI suena como la foto del carnet.
        if (state.vecino && state.vecino !== previous.vecino) audio?.play('foto');
        if (state.figuritas !== previous.figuritas) {
          scene.setCollectedStickers?.(state.figuritas);
          if (state.figuritas.length > previous.figuritas.length) audio?.play('figurita');
        }
        // Tito llama la primera vez que se llega al Obelisco caminando, si hay CV para pasar.
        if (CV_URL && state.recorrido === null && state.zonaCercana === 'obelisco' && previous.zonaCercana !== 'obelisco') state.recibirLlamada();
        if (state.llamada !== previous.llamada) {
          window.clearInterval(ringTimer);
          if (state.llamada) {
            audio?.play('llamada');
            ringTimer = window.setInterval(() => audio?.play('llamada'), 2200);
          }
        }
        if (state.telefonoAbierto !== previous.telefonoAbierto) audio?.play('telefono');
        if (state.notificacion !== previous.notificacion && state.notificacion?.de === 'Tito') audio?.play('notificacion');
        if (state.viaje && state.viaje !== previous.viaje) startTrip(state.viaje.hasta);
        if (state.recorrido !== null && state.recorrido !== previous.recorrido) {
          const place = scene.placeAt(tourOrder[state.recorrido] ?? '');
          if (place) scene.teleportPlayer(place.x, place.z);
        }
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
          state.modoFoto !== previous.modoFoto ||
          state.dniAbierto !== previous.dniAbierto;
        if (state.visitadas.length > previous.visitadas.length) {
          audio?.play(state.visitadas.length === UBICACIONES.length ? 'respetoTotal' : 'respeto');
        } else if (overlayCambio) {
          audio?.play(state.zonaAbierta || state.selectorAbierto || state.mapaAbierto || state.modoFoto || state.dniAbierto ? 'abrir' : 'cerrar');
        } else if (state.zonaCercana && state.zonaCercana !== previous.zonaCercana) {
          audio?.play('zona');
        }
      });
      running.start();
      // La pantalla de carga se va cuando ya hay un frame dibujado debajo.
      const readyFrame = requestAnimationFrame(() => {
        setListo(true);
        audioTimer = window.setTimeout(crearAudio, 250);
      });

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
        window.clearTimeout(audioTimer);
        unsubscribe();
        panel?.destroy();
        input.dispose();
        host.removeEventListener('wheel', onWheel);
        host.removeEventListener('pointermove', onPointerMove);
        host.removeEventListener('pointerleave', onPointerLeave);
        host.removeEventListener('pointerdown', onPointerDown);
        window.removeEventListener('pointerup', onPointerUp);
        host.style.cursor = '';
        interactRef.current = () => {};
        attackRef.current = () => {};
        rotateRef.current = () => {};
        captureRef.current = () => null;
        radio.dispose();
        store.getState().apagarRadio();
        window.clearInterval(ringTimer);
        for (const timer of tripTimers) window.clearTimeout(timer);
        store.getState().cerrarTelefono();
        store.getState().cerrarViaje();
        store.getState().terminarViaje();
        store.getState().salirRecorrido();
        store.getState().cortarLlamada();
        store.getState().setTransporteCercano(null);
        audio?.dispose();
        skyLayer?.dispose();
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
        // Sin cerrarDni: desmontar no es elegir entrar sin DNI.
        store.setState({ dniAbierto: false });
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

  // La primera vez, al terminar de cargar, la bienvenida pide el nombre para el DNI.
  useEffect(() => {
    if (!listo) return;
    const s = store.getState();
    if (!s.vecino && !s.sinDni) s.abrirDni();
  }, [listo, store]);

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

  if (modo === 'eligiendo')
    return (
      <MobileGate
        onJugar={() => {
          void pedirHorizontal();
          setModo('jugando');
        }}
      />
    );

  return (
    <div className="fixed inset-0 overflow-hidden">
      {/* El cielo no es geometría: el canvas es transparente y deja ver este degradé. */}
      <div ref={skyRef} className="sky-sunset absolute inset-0" aria-hidden="true" />
      <div ref={skyLayerRef} className="absolute inset-0 overflow-hidden" aria-hidden="true" />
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
        onAttack={() => attackRef.current()}
        onRotate={(direction) => rotateRef.current(direction)}
        onCapture={() => captureRef.current()}
      />
      <RotatePrompt />
      <LoadingScreen visible={!listo} />
    </div>
  );
}
