import { Howl, Howler } from 'howler';
import type { AmbienceLevels, StreetSound, StreetSoundKind } from '@/game/world/scene';
import {
  arpeggio,
  bikeBell,
  blip,
  busDoor,
  busHorn,
  busRide,
  crowdMurmur,
  dogBark,
  planeRumble,
  carPass,
  cityAmbience,
  crickets,
  footstep,
  horn,
  hornDouble,
  motoPass,
  rain,
  ringtone,
  shutter,
  explosionBoom,
  gunshot,
  ominous,
  punchHit,
  punchWhoosh,
  rocketLaunch,
  subteRide,
  trafficRumble,
  wavDataUri,
  waves,
} from './synth';

/**
 * Volumen maestro de Howler. Antes iba a 1 y al entrar, con la 9 de Julio llena, el
 * tránsito saturaba: 0.6 deja los efectos claros sin que el ambiente tape todo.
 */
const MASTER_VOLUME = 0.6;

/**
 * Motores de la calle (autos, colectivos y motos) sonando a la vez. Sobre la avenida
 * pasa un vehículo cada 0,18 s como mínimo (PASS_GAP en street-sound.ts) y cada pasada
 * dura ~1,5 s: sin tope se apilaban 6-8 voces y la suma saturaba. Con 3 se sigue oyendo
 * el tránsito y cada voz extra se atenúa (ver playStreet).
 */
const MAX_MOTOR_VOICES = 3;
const MOTOR_KINDS: ReadonlySet<StreetSoundKind> = new Set(['auto', 'colectivo', 'moto']);

/** Ambiente general (con los pájaros), bajo. */
const AMBIENCE_VOLUME = 0.12;

/** Volumen máximo de cada capa del ambiente. */
const LAYER_VOLUME: Record<keyof AmbienceLevels, number> = { trafico: 0.18, olas: 0.35, grillos: 0.07, plaza: 0.2 };

/** Segundos entre ráfagas de grillos: no es el campo, suenan cada tanto. */
const CRICKETS_EVERY = [14, 34] as const;

/** Volumen de cada sonido de la calle a distancia cero; el evento lo escala. */
const STREET_VOLUME: Record<StreetSoundKind, number> = {
  auto: 0.16,
  colectivo: 0.2,
  moto: 0.14,
  timbreBici: 0.2,
  bocina: 0.24,
  bocinaDoble: 0.22,
  bocinaColectivo: 0.26,
  ladrido: 0.24,
  puertaColectivo: 0.26,
  avion: 0.3,
};

/*
 * Sonido de Vice Aires con Howler. Los WAV se sintetizan al arrancar (synth.ts): no
 * se descarga ningún archivo. Howler desbloquea el AudioContext con la primera tecla
 * o toque; hasta entonces el ambiente queda esperando.
 */

export type Efecto =
  | 'paso'
  | 'zona'
  | 'abrir'
  | 'cerrar'
  | 'respeto'
  | 'respetoTotal'
  | 'girar'
  | 'foto'
  | 'telefono'
  | 'notificacion'
  | 'llamada'
  | 'figurita'
  | 'colectivo'
  | 'subte'
  | 'pina'
  | 'aire'
  | 'disparo'
  | 'rafaga'
  | 'bazuca'
  | 'explosion'
  | 'modoMartin';

const C5 = 523.25;
const D5 = 587.33;

export class GameAudio {
  private readonly ambience: Howl;
  private readonly rain: Howl;
  private readonly layers: Record<keyof AmbienceLevels, Howl>;
  private readonly effects: Record<Efecto, Howl[]>;
  private readonly street: Record<StreetSoundKind, Howl[]>;
  private step = 0;
  private streetVariant = 0;
  /** Motores que están sonando, para no pasar de MAX_MOTOR_VOICES. */
  private motorVoices: { sound: Howl; id: number }[] = [];
  /** Con la radio sonando, el ambiente y la calle bajan. */
  private duck = 1;
  /** Cuándo puede sonar la próxima ráfaga de grillos (segundos de performance.now). */
  private cricketsAt = performance.now() / 1000 + 5;

  constructor(muted: boolean) {
    const howl = (samples: Float32Array, volume: number, loop = false) =>
      new Howl({ src: [wavDataUri(samples)], format: ['wav'], volume, loop });
    // El ambiente general queda bajo, con los pájaros; encima, las capas por zona.
    this.ambience = howl(cityAmbience(8), AMBIENCE_VOLUME, true);
    this.rain = howl(rain(6), 0, true);
    this.layers = {
      trafico: howl(trafficRumble(8), 0, true),
      olas: howl(waves(8), 0, true),
      // Sin loop: suena una ráfaga cada tanto (ver chirp).
      grillos: howl(crickets(3), 0),
      plaza: howl(crowdMurmur(6), 0, true),
    };
    this.effects = {
      paso: [0, 1, 2].map((variant) => howl(footstep(variant), 0.09)),
      zona: [howl(blip(660, 990, 0.08), 0.2)],
      abrir: [howl(arpeggio(C5, [0, 7, 12], 0.06), 0.28)],
      cerrar: [howl(blip(700, 350, 0.1), 0.2)],
      respeto: [howl(arpeggio(D5, [0, 4, 7, 12], 0.08), 0.34)],
      respetoTotal: [howl(arpeggio(C5, [0, 4, 7, 12, 16, 19, 24], 0.1), 0.4)],
      girar: [howl(blip(420, 640, 0.09), 0.14)],
      foto: [howl(shutter(), 0.3)],
      telefono: [howl(blip(520, 880, 0.07), 0.16)],
      notificacion: [howl(blip(1047, 1568, 0.09), 0.18)],
      llamada: [howl(ringtone(), 0.22)],
      figurita: [howl(arpeggio(C5, [0, 4, 7, 12, 16], 0.07), 0.32)],
      colectivo: [howl(busRide(), 0.35)],
      subte: [howl(subteRide(), 0.35)],
      pina: [howl(punchHit(), 0.45)],
      aire: [howl(punchWhoosh(), 0.2)],
      disparo: [howl(gunshot(), 0.32)],
      rafaga: [howl(gunshot(true), 0.26)],
      bazuca: [howl(rocketLaunch(), 0.32)],
      explosion: [howl(explosionBoom(), 0.45)],
      modoMartin: [howl(ominous(), 0.35)],
    };
    this.street = {
      auto: [0, 1, 2].map((variant) => howl(carPass(variant), 1)),
      colectivo: [howl(carPass(0, true), 1)],
      moto: [howl(motoPass(), 1)],
      timbreBici: [howl(bikeBell(), 1)],
      ladrido: [howl(dogBark(0), 1), howl(dogBark(1), 1)],
      puertaColectivo: [howl(busDoor(), 1)],
      avion: [howl(planeRumble(6), 1)],
      bocina: [howl(horn(), 1)],
      bocinaDoble: [howl(hornDouble(), 1)],
      bocinaColectivo: [howl(busHorn(), 1)],
    };
    Howler.volume(MASTER_VOLUME);
    Howler.mute(muted);
    this.ambience.play();
    for (const [key, layer] of Object.entries(this.layers)) if (key !== 'grillos') layer.play();
  }

  /**
   * Capas del ambiente según dónde está el jugador. Cada loop suena siempre y solo
   * cambia su volumen; se toca el gain únicamente si cambió algo audible.
   */
  setAmbience(levels: AmbienceLevels) {
    for (const key of ['trafico', 'olas', 'grillos', 'plaza'] as const) {
      const layer = this.layers[key];
      const volume = LAYER_VOLUME[key] * Math.min(1, Math.max(0, levels[key])) * this.duck;
      if (Math.abs(layer.volume() - volume) > 0.005) layer.volume(volume);
      if (key === 'grillos') this.chirp(layer, volume);
    }
  }

  /** Una ráfaga de grillos cada 14 a 34 s, si es de noche y no está sonando otra. */
  private chirp(layer: Howl, volume: number) {
    const now = performance.now() / 1000;
    if (volume <= 0.005 || layer.playing() || now < this.cricketsAt) return;
    layer.play();
    this.cricketsAt = now + CRICKETS_EVERY[0] + Math.random() * (CRICKETS_EVERY[1] - CRICKETS_EVERY[0]);
  }

  /** 0 sin lluvia, 1 lluvia plena: el loop de lluvia sube, baja y se apaga. */
  setRain(amount: number) {
    const volume = 0.45 * Math.min(1, Math.max(0, amount));
    if (volume > 0.005 && !this.rain.playing()) this.rain.play();
    if (volume <= 0.005 && this.rain.playing()) this.rain.pause();
    if (Math.abs(this.rain.volume() - volume) > 0.005) this.rain.volume(volume);
  }

  play(efecto: Efecto) {
    const variants = this.effects[efecto];
    // Los pasos alternan timbres para que no suenen a metrónomo.
    const index = efecto === 'paso' ? this.step++ % variants.length : 0;
    variants[index]?.play();
  }

  /** Un auto que pasa o una bocina, con su volumen y de qué lado suena. */
  playStreet({ kind, volume, pan }: StreetSound) {
    if (volume <= 0.01) return;
    const motor = MOTOR_KINDS.has(kind);
    let crowd = 1;
    if (motor) {
      this.motorVoices = this.motorVoices.filter((v) => v.sound.playing(v.id));
      if (this.motorVoices.length >= MAX_MOTOR_VOICES) return;
      // La segunda y la tercera voz entran más bajas: la suma no crece lineal.
      crowd = 1 / Math.sqrt(this.motorVoices.length + 1);
    }
    const variants = this.street[kind];
    const sound = variants[this.streetVariant++ % variants.length];
    if (!sound) return;
    const id = sound.play();
    sound.volume(STREET_VOLUME[kind] * volume * this.duck * crowd, id);
    sound.stereo(pan, id);
    if (motor) this.motorVoices.push({ sound, id });
  }

  /** Radio sonando: el ambiente y la calle quedan a menos de la mitad para que se la escuche. */
  setRadio(playing: boolean) {
    this.duck = playing ? 0.45 : 1;
    this.ambience.volume(AMBIENCE_VOLUME * this.duck);
  }

  setMuted(muted: boolean) {
    Howler.mute(muted);
  }

  dispose() {
    this.ambience.unload();
    this.rain.unload();
    for (const layer of Object.values(this.layers)) layer.unload();
    for (const variants of [...Object.values(this.effects), ...Object.values(this.street)]) for (const sound of variants) sound.unload();
  }
}
