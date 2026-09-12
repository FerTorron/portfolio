import { RADIO_STATIONS } from './radio-stations';

export type RadioSignal = 'sintonizando' | 'sonando' | 'sin-senal';

/** Busca el link actual de una emisora cuando el guardado deja de andar. */
const LOOKUP = 'https://all.api.radio-browser.info/json/stations/byuuid/';
const VOLUME = 0.55;

/*
 * Radio del juego con un <audio> nativo: un stream en vivo no tiene fin, y Howler (que
 * carga los efectos enteros) no sirve para eso. Solo suena cuando alguien la prende:
 * nunca arranca sola.
 */
export class Radio {
  private readonly audio = new Audio();
  private tuned: number | null = null;
  /** Cada sintonía nueva invalida lo que quedó pendiente de la anterior. */
  private attempt = 0;
  private fallbackTried = false;

  constructor(private readonly onSignal: (signal: RadioSignal) => void) {
    this.audio.preload = 'none';
    this.audio.volume = VOLUME;
    this.audio.addEventListener('playing', () => {
      if (this.tuned !== null) this.onSignal('sonando');
    });
    this.audio.addEventListener('waiting', () => {
      if (this.tuned !== null) this.onSignal('sintonizando');
    });
    this.audio.addEventListener('error', () => {
      if (this.tuned !== null) void this.recover(this.attempt);
    });
  }

  /** Una emisora de RADIO_STATIONS, o null para apagar. */
  tune(index: number | null) {
    this.attempt++;
    this.fallbackTried = false;
    const station = index === null ? undefined : RADIO_STATIONS[index];
    this.tuned = station ? index : null;
    if (!station) {
      this.audio.pause();
      this.audio.removeAttribute('src');
      this.audio.load();
      return;
    }
    this.onSignal('sintonizando');
    this.start(station.url, this.attempt);
  }

  setMuted(muted: boolean) {
    this.audio.muted = muted;
  }

  dispose() {
    this.tune(null);
  }

  private start(url: string, attempt: number) {
    this.audio.src = url;
    this.audio.play().catch((error: unknown) => {
      if (attempt !== this.attempt || this.tuned === null) return;
      // Sin un toque o una tecla el navegador no deja sonar: no es culpa del link.
      if (error instanceof DOMException && error.name === 'NotAllowedError') this.onSignal('sin-senal');
      else void this.recover(attempt);
    });
  }

  /** Si el link falla, una vez por sintonía se pide el actual a Radio Browser; si no, sin señal. */
  private async recover(attempt: number) {
    const station = this.tuned === null ? undefined : RADIO_STATIONS[this.tuned];
    if (!station || attempt !== this.attempt) return;
    if (this.fallbackTried) {
      this.onSignal('sin-senal');
      return;
    }
    this.fallbackTried = true;
    try {
      const response = await fetch(LOOKUP + station.uuid);
      const found: unknown = await response.json();
      const first: unknown = Array.isArray(found) ? found[0] : null;
      const resolved = typeof first === 'object' && first !== null && 'url_resolved' in first ? first.url_resolved : null;
      if (attempt !== this.attempt) return;
      if (typeof resolved !== 'string' || resolved === '') {
        this.onSignal('sin-senal');
        return;
      }
      this.start(resolved.replace(/^http:/, 'https:'), attempt);
    } catch {
      if (attempt === this.attempt) this.onSignal('sin-senal');
    }
  }
}
