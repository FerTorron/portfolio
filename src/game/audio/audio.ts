import { Howl, Howler } from 'howler';
import { arpeggio, blip, cityAmbience, footstep, horn, rain, wavDataUri } from './synth';

/*
 * Sonido de Vice Aires con Howler. Los WAV se sintetizan al arrancar (synth.ts): no
 * se descarga ningún archivo. Howler desbloquea el AudioContext con la primera tecla
 * o toque; hasta entonces el ambiente queda esperando.
 */

export type Efecto = 'paso' | 'zona' | 'abrir' | 'cerrar' | 'respeto' | 'respetoTotal' | 'bocina' | 'girar';

const C5 = 523.25;
const D5 = 587.33;

export class GameAudio {
  private readonly ambience: Howl;
  private readonly rain: Howl;
  private readonly effects: Record<Efecto, Howl[]>;
  private step = 0;

  constructor(muted: boolean) {
    const howl = (samples: Float32Array, volume: number, loop = false) =>
      new Howl({ src: [wavDataUri(samples)], format: ['wav'], volume, loop });
    this.ambience = howl(cityAmbience(8), 0.35, true);
    this.rain = howl(rain(6), 0, true);
    this.effects = {
      paso: [0, 1, 2].map((variant) => howl(footstep(variant), 0.16)),
      zona: [howl(blip(660, 990, 0.08), 0.2)],
      abrir: [howl(arpeggio(C5, [0, 7, 12], 0.06), 0.28)],
      cerrar: [howl(blip(700, 350, 0.1), 0.2)],
      respeto: [howl(arpeggio(D5, [0, 4, 7, 12], 0.08), 0.34)],
      respetoTotal: [howl(arpeggio(C5, [0, 4, 7, 12, 16, 19, 24], 0.1), 0.4)],
      bocina: [howl(horn(), 0.22)],
      girar: [howl(blip(420, 640, 0.09), 0.14)],
    };
    Howler.mute(muted);
    this.ambience.play();
  }

  /** 0 sin lluvia, 1 lluvia plena: el loop de lluvia sube, baja y se apaga. */
  setRain(amount: number) {
    const volume = 0.45 * Math.min(1, Math.max(0, amount));
    if (volume > 0.005 && !this.rain.playing()) this.rain.play();
    if (volume <= 0.005 && this.rain.playing()) this.rain.pause();
    this.rain.volume(volume);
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
    for (const variants of Object.values(this.effects)) for (const sound of variants) sound.unload();
  }
}
