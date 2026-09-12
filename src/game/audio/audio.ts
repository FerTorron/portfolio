import { Howl, Howler } from 'howler';
import type { AmbienceLevels } from '@/game/world/scene';
import { arpeggio, blip, cityAmbience, crickets, footstep, horn, rain, shutter, trafficRumble, wavDataUri, waves } from './synth';

/** Volumen máximo de cada capa del ambiente. */
const LAYER_VOLUME: Record<keyof AmbienceLevels, number> = { trafico: 0.3, olas: 0.35, grillos: 0.18 };

/*
 * Sonido de Vice Aires con Howler. Los WAV se sintetizan al arrancar (synth.ts): no
 * se descarga ningún archivo. Howler desbloquea el AudioContext con la primera tecla
 * o toque; hasta entonces el ambiente queda esperando.
 */

export type Efecto = 'paso' | 'zona' | 'abrir' | 'cerrar' | 'respeto' | 'respetoTotal' | 'bocina' | 'girar' | 'foto';

const C5 = 523.25;
const D5 = 587.33;

export class GameAudio {
  private readonly ambience: Howl;
  private readonly rain: Howl;
  private readonly layers: Record<keyof AmbienceLevels, Howl>;
  private readonly effects: Record<Efecto, Howl[]>;
  private step = 0;

  constructor(muted: boolean) {
    const howl = (samples: Float32Array, volume: number, loop = false) =>
      new Howl({ src: [wavDataUri(samples)], format: ['wav'], volume, loop });
    // El ambiente general queda bajo, con los pájaros; encima, las capas por zona.
    this.ambience = howl(cityAmbience(8), 0.12, true);
    this.rain = howl(rain(6), 0, true);
    this.layers = { trafico: howl(trafficRumble(8), 0, true), olas: howl(waves(8), 0, true), grillos: howl(crickets(4), 0, true) };
    this.effects = {
      paso: [0, 1, 2].map((variant) => howl(footstep(variant), 0.16)),
      zona: [howl(blip(660, 990, 0.08), 0.2)],
      abrir: [howl(arpeggio(C5, [0, 7, 12], 0.06), 0.28)],
      cerrar: [howl(blip(700, 350, 0.1), 0.2)],
      respeto: [howl(arpeggio(D5, [0, 4, 7, 12], 0.08), 0.34)],
      respetoTotal: [howl(arpeggio(C5, [0, 4, 7, 12, 16, 19, 24], 0.1), 0.4)],
      bocina: [howl(horn(), 0.22)],
      girar: [howl(blip(420, 640, 0.09), 0.14)],
      foto: [howl(shutter(), 0.3)],
    };
    Howler.mute(muted);
    this.ambience.play();
    for (const layer of Object.values(this.layers)) layer.play();
  }

  /**
   * Capas del ambiente según dónde está el jugador. Cada loop suena siempre y solo
   * cambia su volumen; se toca el gain únicamente si cambió algo audible.
   */
  setAmbience(levels: AmbienceLevels) {
    for (const key of ['trafico', 'olas', 'grillos'] as const) {
      const layer = this.layers[key];
      const volume = LAYER_VOLUME[key] * Math.min(1, Math.max(0, levels[key]));
      if (Math.abs(layer.volume() - volume) > 0.005) layer.volume(volume);
    }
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

  setMuted(muted: boolean) {
    Howler.mute(muted);
  }

  dispose() {
    this.ambience.unload();
    this.rain.unload();
    for (const layer of Object.values(this.layers)) layer.unload();
    for (const variants of Object.values(this.effects)) for (const sound of variants) sound.unload();
  }
}
