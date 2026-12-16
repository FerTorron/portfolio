/*
 * Sonidos de Vice Aires sintetizados en el navegador: ningún archivo de audio se
 * descarga ni tiene licencia. Cada función devuelve muestras mono en [-1, 1] y
 * encodeWav las empaqueta como WAV para Howler. Lógica pura, testeada en synth.test.ts.
 */

export const SAMPLE_RATE = 22050;

/** Pseudoaleatorio determinista: el mismo sonido en cada carga. */
function noise(seed: number) {
  let state = seed >>> 0 || 1;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return ((state >>> 0) / 0xffffffff) * 2 - 1;
  };
}

const samplesFor = (seconds: number) => Math.max(1, Math.round(seconds * SAMPLE_RATE));
const square = (phase: number) => (phase % 1 < 0.5 ? 1 : -1);
const triangle = (phase: number) => 1 - 4 * Math.abs((phase % 1) - 0.5);

/** Envolvente con ataque lineal y caída exponencial. */
const envelope = (t: number, attack: number, decay: number) => (t < attack ? t / attack : Math.exp(-(t - attack) / decay));

function normalize(samples: Float32Array, peak: number) {
  let max = 0;
  for (const s of samples) max = Math.max(max, Math.abs(s));
  if (max === 0) return samples;
  const gain = peak / max;
  for (let i = 0; i < samples.length; i++) samples[i] = (samples[i] ?? 0) * gain;
  return samples;
}

/**
 * Paso de zapatilla: un golpe grave y apagado con un roce suave, sin el chasquido del
 * ataque (el ruido filtrado corto sonaba a disparo). `variant` cambia apenas el tono.
 */
export function footstep(variant = 0) {
  const out = new Float32Array(samplesFor(0.12));
  const random = noise(101 + variant * 7919);
  let low = 0;
  let lower = 0;
  let phase = 0;
  const pitch = 95 + variant * 12;
  for (let i = 0; i < out.length; i++) {
    const t = i / SAMPLE_RATE;
    // Dos pasabajos seguidos: casi nada de agudo.
    low += 0.05 * (random() - low);
    lower += 0.2 * (low - lower);
    phase += (pitch * (1 - t * 2)) / SAMPLE_RATE;
    const thump = Math.sin(phase * Math.PI * 2) * envelope(t, 0.012, 0.03);
    out[i] = thump * 0.7 + lower * 3 * envelope(t, 0.015, 0.045);
  }
  return normalize(out, 0.45);
}

/** Blip de interfaz de onda cuadrada que sube o baja de tono. */
export function blip(from: number, to: number, seconds = 0.12) {
  const out = new Float32Array(samplesFor(seconds));
  let phase = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / SAMPLE_RATE;
    const frequency = from + (to - from) * (t / seconds);
    phase += frequency / SAMPLE_RATE;
    out[i] = square(phase) * 0.5 * envelope(t, 0.005, seconds / 3);
  }
  return normalize(out, 0.6);
}

/** Arpegio de triángulo: cada nota en semitonos sobre `base`. */
export function arpeggio(base: number, semitones: readonly number[], noteSeconds = 0.09) {
  const noteLength = samplesFor(noteSeconds);
  const out = new Float32Array(noteLength * semitones.length + samplesFor(0.25));
  semitones.forEach((semitone, n) => {
    const frequency = base * 2 ** (semitone / 12);
    let phase = 0;
    for (let i = 0; i < out.length - n * noteLength; i++) {
      const t = i / SAMPLE_RATE;
      phase += frequency / SAMPLE_RATE;
      const k = n * noteLength + i;
      out[k] = (out[k] ?? 0) + (triangle(phase) * 0.6 + square(phase * 2) * 0.1) * envelope(t, 0.004, 0.12);
    }
  });
  return normalize(out, 0.65);
}

/**
 * Bocina: dos cuadradas desafinadas con un poco de vibrato, apenas filtradas para que no
 * piquen. `beeps` corta el sonido en toques iguales (el "pi-pi" de un auto apurado).
 */
export function horn(seconds = 0.32, low = 392, high = 466, beeps = 1) {
  const out = new Float32Array(samplesFor(seconds));
  const beep = seconds / (beeps * 1.6 - 0.6);
  let a = 0;
  let b = 0;
  let smooth = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / SAMPLE_RATE;
    const wobble = 1 + Math.sin(t * 38) * 0.01;
    a += (low * wobble) / SAMPLE_RATE;
    b += (high * wobble) / SAMPLE_RATE;
    // Cada toque dura `beep` y la pausa entre toques, 0,6 de eso.
    const local = t % (beep * 1.6);
    const on = local < beep ? Math.min(1, local / 0.01, (beep - local) / 0.03) : 0;
    smooth += 0.35 * ((square(a) + square(b)) * 0.25 * on - smooth);
    out[i] = smooth;
  }
  return normalize(out, 0.5);
}

/** Timbre de bici: dos "riiin" metálicos, parciales inarmónicos que se apagan rápido. */
export function bikeBell() {
  const seconds = 0.6;
  const out = new Float32Array(samplesFor(seconds));
  const partials = [
    [2093, 0.6],
    [2637, 0.3],
    [5230, 0.15],
  ] as const;
  for (let i = 0; i < out.length; i++) {
    const t = i / SAMPLE_RATE;
    let ring = 0;
    for (const start of [0, 0.18]) if (t >= start) ring += envelope(t - start, 0.002, 0.1);
    let tone = 0;
    for (const [frequency, amplitude] of partials) tone += Math.sin(t * frequency * Math.PI * 2) * amplitude;
    out[i] = tone * ring;
  }
  return normalize(out, 0.5);
}

/** Ladrido doble: voz corta con el tono que sube y baja y algo de aire. `variant` cambia el tamaño del perro. */
export function dogBark(variant = 0) {
  const seconds = 0.5;
  const out = new Float32Array(samplesFor(seconds));
  const random = noise(887 + variant * 131);
  const base = 340 - variant * 70;
  let phase = 0;
  let body = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / SAMPLE_RATE;
    let value = 0;
    for (const start of [0, 0.22]) {
      const local = t - start;
      if (local < 0 || local > 0.14) continue;
      phase += (base * (1 + 0.5 * Math.sin((Math.PI * local) / 0.14))) / SAMPLE_RATE;
      const voice = (2 * (phase % 1) - 1) * 0.8 + random() * 0.35;
      value += voice * envelope(local, 0.006, 0.05);
    }
    body += 0.35 * (value - body);
    out[i] = body;
  }
  return normalize(out, 0.5);
}

/** Puerta del colectivo que se abre: resoplido neumático y el golpe de la hoja al final. */
export function busDoor() {
  const seconds = 0.7;
  const out = new Float32Array(samplesFor(seconds));
  const random = noise(563);
  let hiss = 0;
  let hissSlow = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / SAMPLE_RATE;
    const r = random();
    hiss += 0.6 * (r - hiss);
    hissSlow += 0.15 * (hiss - hissSlow);
    const puff = (hiss - hissSlow) * envelope(t, 0.01, 0.2);
    const thunk = t > 0.42 ? Math.sin((t - 0.42) * 110 * Math.PI * 2) * envelope(t - 0.42, 0.003, 0.05) * 0.8 : 0;
    out[i] = puff + thunk;
  }
  return normalize(out, 0.5);
}

/** Avión que pasa alto: un rumor grave que crece y se va en unos segundos. */
export function planeRumble(seconds = 6) {
  const out = new Float32Array(samplesFor(seconds));
  const random = noise(601);
  let brown = 0;
  let low = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / SAMPLE_RATE;
    const r = random();
    brown = (brown + r * 0.02) * 0.997;
    low += 0.08 * (r - low);
    const swell = Math.sin((Math.PI * t) / seconds) ** 2;
    out[i] = (brown * 4 + low * 0.6 + Math.sin(t * 92 * Math.PI * 2) * 0.05) * swell;
  }
  return normalize(out, 0.5);
}

/**
 * Murmullo de gente en la plaza: varias voces que no se entienden, hechas con ruido en la
 * banda de la voz y "sílabas" que suben y bajan a ritmos distintos. Loop sin costura.
 */
export function crowdMurmur(seconds = 6) {
  const length = samplesFor(seconds);
  const seam = samplesFor(0.75);
  const raw = new Float32Array(length + seam);
  const random = noise(419);
  const voices = [
    [3.1, 0.2],
    [4.3, 1.7],
    [2.6, 2.9],
    [5.2, 0.8],
  ] as const;
  let band = 0;
  let bandSlow = 0;
  for (let i = 0; i < raw.length; i++) {
    const t = i / SAMPLE_RATE;
    const r = random();
    band += 0.25 * (r - band);
    bandSlow += 0.04 * (band - bandSlow);
    let syllables = 0;
    for (const [rate, offset] of voices) syllables += Math.max(0, Math.sin(t * rate * Math.PI * 2 + offset)) ** 3 * (0.6 + 0.4 * Math.sin(t * 0.3 + offset));
    raw[i] = (band - bandSlow) * syllables;
  }
  return normalize(seamless(raw, length, seam), 0.45);
}

/** Moto de reparto que pasa: motor agudo y áspero (cuadrada filtrada), rápido y con Doppler. */
export function motoPass() {
  const seconds = 1.1;
  const out = new Float32Array(samplesFor(seconds));
  const random = noise(419);
  const center = seconds * 0.45;
  let phase = 0;
  let body = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / SAMPLE_RATE;
    const fromCenter = t - center;
    const closeness = 1 / (1 + (fromCenter / 0.2) ** 2);
    phase += (128 * (1 + 0.1 * Math.tanh(-fromCenter * 6))) / SAMPLE_RATE;
    const buzz = square(phase) * (1 + 0.3 * random());
    body += 0.3 * (buzz - body);
    const edges = Math.min(1, t / 0.04, (seconds - t) / 0.04);
    out[i] = body * closeness * edges;
  }
  return normalize(out, 0.5);
}

/** Timbre del teléfono: trino de dos notas que se corta, dos veces. */
export function ringtone() {
  const seconds = 1.1;
  const out = new Float32Array(samplesFor(seconds));
  let phase = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / SAMPLE_RATE;
    // Dos ráfagas de 0,4 s con una pausa; dentro, la nota alterna cada 40 ms.
    const burst = t % 0.55;
    const on = burst < 0.4 ? Math.min(1, burst / 0.01, (0.4 - burst) / 0.02) : 0;
    const frequency = Math.floor(t / 0.04) % 2 === 0 ? 1318.5 : 1568;
    phase += frequency / SAMPLE_RATE;
    out[i] = (triangle(phase) * 0.7 + square(phase) * 0.12) * on;
  }
  return normalize(out, 0.5);
}

/**
 * Colectivo que arranca: el resoplido de la puerta (ruido que se apaga) y el motor que
 * sube de vueltas.
 */
export function busRide() {
  const seconds = 1.6;
  const out = new Float32Array(samplesFor(seconds));
  const random = noise(733);
  let hiss = 0;
  let hissSlow = 0;
  let body = 0;
  let phase = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / SAMPLE_RATE;
    const r = random();
    hiss += 0.5 * (r - hiss);
    hissSlow += 0.1 * (hiss - hissSlow);
    const door = (hiss - hissSlow) * envelope(t, 0.02, 0.18) * 0.9;
    phase += (55 + 45 * Math.min(1, Math.max(0, t - 0.35) / 1.1)) / SAMPLE_RATE;
    body += 0.12 * (2 * (phase % 1) - 1 - body);
    const engine = body * Math.min(1, Math.max(0, t - 0.3) / 0.3) * Math.min(1, (seconds - t) / 0.3) * 1.6;
    out[i] = door + engine;
  }
  return normalize(out, 0.55);
}

/** Piña que pega: un "pum" grave que cae de tono con un chasquido corto encima, de dibujito. */
export function punchHit() {
  const out = new Float32Array(samplesFor(0.22));
  const random = noise(977);
  let low = 0;
  let phase = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / SAMPLE_RATE;
    low += 0.35 * (random() - low);
    phase += (55 + 140 * Math.exp(-t / 0.04)) / SAMPLE_RATE;
    const thump = Math.sin(phase * Math.PI * 2) * envelope(t, 0.004, 0.06);
    out[i] = thump + low * 1.4 * envelope(t, 0.001, 0.012);
  }
  return normalize(out, 0.8);
}

/** Piña al aire: un soplido corto de ruido que sube y baja. */
export function punchWhoosh() {
  const out = new Float32Array(samplesFor(0.2));
  const random = noise(4241);
  let low = 0;
  let band = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / SAMPLE_RATE;
    low += 0.08 * (random() - low);
    band += 0.5 * (low - band);
    out[i] = (low - band) * Math.sin(Math.PI * Math.min(1, t / 0.2));
  }
  return normalize(out, 0.5);
}

/** Tiro: un estallido de ruido seco con un golpe grave abajo. `short` es el de la AK, más corto. */
export function gunshot(short = false) {
  const seconds = short ? 0.12 : 0.22;
  const out = new Float32Array(samplesFor(seconds));
  const random = noise(short ? 631 : 557);
  let low = 0;
  let phase = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / SAMPLE_RATE;
    low += 0.4 * (random() - low);
    phase += (70 + 90 * Math.exp(-t / 0.02)) / SAMPLE_RATE;
    const crack = random() * envelope(t, 0.001, short ? 0.012 : 0.02);
    const body = low * envelope(t, 0.002, short ? 0.03 : 0.06);
    out[i] = crack * 0.9 + body * 0.8 + Math.sin(phase * Math.PI * 2) * envelope(t, 0.003, 0.05) * 0.6;
  }
  return normalize(out, short ? 0.65 : 0.8);
}

/** Explosión: un estruendo grave de ruido filtrado que tarda en apagarse. */
export function explosionBoom() {
  const out = new Float32Array(samplesFor(1.2));
  const random = noise(881);
  let low = 0;
  let lower = 0;
  let phase = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / SAMPLE_RATE;
    low += 0.12 * (random() - low);
    lower += 0.05 * (low - lower);
    phase += (40 + 60 * Math.exp(-t / 0.08)) / SAMPLE_RATE;
    out[i] = lower * 5 * envelope(t, 0.005, 0.35) + low * envelope(t, 0.002, 0.08) + Math.sin(phase * Math.PI * 2) * envelope(t, 0.005, 0.25) * 0.8;
  }
  return normalize(out, 0.9);
}

/** Bazuca: el cohete que sale, un soplido que se aleja. */
export function rocketLaunch() {
  const out = new Float32Array(samplesFor(0.5));
  const random = noise(1373);
  let low = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / SAMPLE_RATE;
    low += (0.25 - t * 0.35) * (random() - low);
    out[i] = low * envelope(t, 0.01, 0.2) + random() * envelope(t, 0.001, 0.01) * 0.5;
  }
  return normalize(out, 0.6);
}

/** Modo Martín: tres notas graves que bajan, como cuando algo sale mal en una película. */
export function ominous() {
  const notes = [110, 103.83, 98];
  const step = 0.28;
  const out = new Float32Array(samplesFor(step * notes.length + 0.6));
  notes.forEach((frequency, n) => {
    const start = Math.round(n * step * SAMPLE_RATE);
    let phase = 0;
    for (let i = start; i < out.length; i++) {
      const t = (i - start) / SAMPLE_RATE;
      phase += frequency / SAMPLE_RATE;
      out[i] = (out[i] ?? 0) + (square(phase) * 0.4 + Math.sin(phase * Math.PI * 4) * 0.6) * envelope(t, 0.01, 0.22);
    }
  });
  return normalize(out, 0.55);
}

/** Subte: el "ding-dong" de las puertas y el traqueteo grave del tren que sale. */
export function subteRide() {
  const seconds = 1.8;
  const out = new Float32Array(samplesFor(seconds));
  const random = noise(977);
  let rumble = 0;
  let phaseA = 0;
  let phaseB = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / SAMPLE_RATE;
    phaseA += 659.25 / SAMPLE_RATE;
    phaseB += 523.25 / SAMPLE_RATE;
    const chime = triangle(phaseA) * envelope(t, 0.005, 0.25) * 0.6 + (t > 0.28 ? triangle(phaseB) * envelope(t - 0.28, 0.005, 0.3) * 0.6 : 0);
    rumble += 0.02 * (random() - rumble);
    // El traqueteo: golpes de las ruedas cada vez más seguidos.
    const clack = Math.exp(-((t * (4 + t * 3)) % 1) * 12) * 0.4;
    const train = (rumble * 14 + clack * random()) * Math.min(1, Math.max(0, t - 0.5) / 0.4) * Math.min(1, (seconds - t) / 0.3);
    out[i] = chime + train;
  }
  return normalize(out, 0.55);
}

/** Dos toques cortos y más agudos. */
export const hornDouble = () => horn(0.3, 440, 554, 2);

/** La bocina grave y larga de un colectivo. */
export const busHorn = () => horn(0.6, 233, 277);

/**
 * Un auto que pasa: motor grave (diente de sierra filtrado con algo de irregularidad) y
 * roce de las ruedas, que suben, pasan y se alejan con el tono cayendo (Doppler).
 * `heavy`: colectivo, más grave y más lento.
 */
export function carPass(variant = 0, heavy = false) {
  const seconds = heavy ? 2 : 1.5;
  const out = new Float32Array(samplesFor(seconds));
  const random = noise(311 + variant * 977 + (heavy ? 5 : 0));
  const center = seconds * 0.45;
  const width = heavy ? 0.45 : 0.32;
  const base = heavy ? 48 : 78 + variant * 9;
  let phase = 0;
  let body = 0;
  let hiss = 0;
  let hissSlow = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / SAMPLE_RATE;
    const fromCenter = t - center;
    const closeness = 1 / (1 + (fromCenter / width) ** 2);
    phase += (base * (1 + 0.07 * Math.tanh(-fromCenter * 4))) / SAMPLE_RATE;
    const saw = 2 * (phase % 1) - 1;
    const firing = 1 + 0.25 * Math.sin(phase * Math.PI);
    body += 0.18 * (saw * firing - body);
    const r = random();
    hiss += 0.35 * (r - hiss);
    hissSlow += 0.08 * (hiss - hissSlow);
    const edges = Math.min(1, t / 0.05, (seconds - t) / 0.05);
    out[i] = (body * 1.2 + saw * 0.06 + (hiss - hissSlow) * 0.5) * closeness * edges;
  }
  return normalize(out, 0.6);
}

/**
 * Ambiente de la avenida: rumor grave de tránsito, olas lejanas que van y vienen y
 * algún pájaro. Se cruza el final con el principio para que el loop no tenga costura.
 */
export function cityAmbience(seconds = 8) {
  const length = samplesFor(seconds);
  const seam = samplesFor(0.75);
  const raw = new Float32Array(length + seam);
  const random = noise(7);
  let brown = 0;
  let surf = 0;
  for (let i = 0; i < raw.length; i++) {
    const t = i / SAMPLE_RATE;
    brown = (brown + random() * 0.02) * 0.995;
    surf += 0.08 * (random() - surf);
    // Olas: dos ciclos por loop, así el cruce de la costura cae en la misma fase. El ruido
    // grave y las olas quedan bajos: fuertes sonaban a viento (las olas tienen su capa).
    const swell = 0.5 - 0.5 * Math.cos((t / seconds) * Math.PI * 4);
    raw[i] = brown * 1.1 + surf * 0.12 * swell * swell;
  }
  // Pájaros: silbidos cortos que suben de tono.
  for (const start of [1.3, 1.5, 5.2]) {
    const offset = samplesFor(start);
    let phase = 0;
    for (let i = 0; i < samplesFor(0.12); i++) {
      const t = i / SAMPLE_RATE;
      phase += (2600 + t * 9000) / SAMPLE_RATE;
      const k = offset + i;
      raw[k] = (raw[k] ?? 0) + Math.sin(phase * Math.PI * 2) * 0.05 * Math.sin((t / 0.12) * Math.PI);
    }
  }
  const out = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    const tail = i < seam ? (raw[length + i] ?? 0) * (1 - i / seam) : 0;
    const head = (raw[i] ?? 0) * (i < seam ? i / seam : 1);
    out[i] = head + tail;
  }
  return normalize(out, 0.5);
}

/** Cruza el final con el principio para que el loop no tenga costura. */
function seamless(raw: Float32Array, length: number, seam: number) {
  const out = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    const tail = i < seam ? (raw[length + i] ?? 0) * (1 - i / seam) : 0;
    const head = (raw[i] ?? 0) * (i < seam ? i / seam : 1);
    out[i] = head + tail;
  }
  return out;
}

/**
 * Tránsito de fondo: varios motores lejanos en marcha (dientes de sierra graves que suben
 * y bajan de a poco), roce de ruedas que crece cuando pasa alguno, y apenas ruido grave.
 * Antes era casi todo ruido y sonaba a viento o a mar.
 */
export function trafficRumble(seconds = 8) {
  const length = samplesFor(seconds);
  const seam = samplesFor(0.75);
  const raw = new Float32Array(length + seam);
  const random = noise(41);
  const engines = [
    [62, 0.13, 0.4],
    [81, 0.21, 1.9],
    [97, 0.17, 3.3],
    [118, 0.29, 5.1],
  ] as const;
  const phases = engines.map(() => 0);
  let body = 0;
  let hiss = 0;
  let hissSlow = 0;
  let brown = 0;
  const passes = [0.8, 2.9, 4.4, 6.6];
  for (let i = 0; i < raw.length; i++) {
    const t = i / SAMPLE_RATE;
    let hum = 0;
    engines.forEach(([frequency, rate, offset], k) => {
      const wave = Math.sin(t * rate * Math.PI * 2 + offset);
      phases[k] = (phases[k] ?? 0) + (frequency * (1 + 0.03 * wave)) / SAMPLE_RATE;
      hum += (2 * ((phases[k] ?? 0) % 1) - 1) * (0.55 + 0.45 * Math.sin(t * rate * 1.4 * Math.PI + offset));
    });
    body += 0.06 * (hum - body);
    const r = random();
    hiss += 0.3 * (r - hiss);
    hissSlow += 0.05 * (hiss - hissSlow);
    brown = (brown + r * 0.02) * 0.996;
    let swell = 0;
    for (const at of passes) swell += Math.exp(-(((t - at) / 0.5) ** 2));
    raw[i] = body * 1.4 + brown * 0.8 + (hiss - hissSlow) * 0.35 * (0.3 + swell);
  }
  return normalize(seamless(raw, length, seam), 0.5);
}

/** Olas: rompen y se retiran dos veces por loop. */
export function waves(seconds = 8) {
  const length = samplesFor(seconds);
  const seam = samplesFor(0.75);
  const raw = new Float32Array(length + seam);
  const random = noise(59);
  let surf = 0;
  let low = 0;
  for (let i = 0; i < raw.length; i++) {
    const t = i / SAMPLE_RATE;
    surf += 0.12 * (random() - surf);
    low += 0.01 * (random() - low);
    const swell = 0.5 - 0.5 * Math.cos((t / seconds) * Math.PI * 4);
    raw[i] = surf * swell ** 3 * 0.9 + low * 2 * swell;
  }
  return normalize(seamless(raw, length, seam), 0.5);
}

/** Grillos: ráfagas de tres chirridos agudos de varios grillos desfasados. */
export function crickets(seconds = 4) {
  const out = new Float32Array(samplesFor(seconds));
  for (const [frequency, offset, every] of [
    [4400, 0.1, 0.8],
    [4750, 0.45, 1],
    [4100, 0.7, 1.3],
  ] as const) {
    let phase = 0;
    for (let i = 0; i < out.length; i++) {
      const t = i / SAMPLE_RATE;
      phase += frequency / SAMPLE_RATE;
      const local = (((t - offset) % every) + every) % every;
      const pulse = local < 0.18 && local % 0.06 < 0.025 ? Math.sin(((local % 0.06) / 0.025) * Math.PI) : 0;
      out[i] = (out[i] ?? 0) + Math.sin(phase * Math.PI * 2) * pulse * 0.3;
    }
  }
  return normalize(out, 0.45);
}

/** Obturador de cámara: dos clics de ruido muy cortos. */
export function shutter() {
  const out = new Float32Array(samplesFor(0.16));
  const random = noise(311);
  const click = (t: number) => (t >= 0 && t < 0.03 ? Math.exp(-t / 0.006) : 0);
  for (let i = 0; i < out.length; i++) {
    const t = i / SAMPLE_RATE;
    out[i] = random() * (click(t) + 0.8 * click(t - 0.09));
  }
  return normalize(out, 0.6);
}

/** Lluvia: siseo de ruido filtrado con gotas sueltas. Se cruza el final con el principio. */
export function rain(seconds = 6) {
  const length = samplesFor(seconds);
  const seam = samplesFor(0.5);
  const raw = new Float32Array(length + seam);
  const random = noise(23);
  let hiss = 0;
  let low = 0;
  for (let i = 0; i < raw.length; i++) {
    hiss += 0.55 * (random() - hiss);
    low += 0.04 * (random() - low);
    raw[i] = hiss * 0.5 + low * 0.8;
  }
  const dropLength = samplesFor(0.012);
  for (let k = 0; k < Math.round(seconds * 14); k++) {
    const offset = Math.floor(((random() + 1) / 2) * (raw.length - dropLength));
    const amplitude = 0.15 + ((random() + 1) / 2) * 0.35;
    for (let i = 0; i < dropLength; i++) {
      const j = offset + i;
      raw[j] = (raw[j] ?? 0) + random() * amplitude * Math.exp(-i / (dropLength / 4));
    }
  }
  const out = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    const tail = i < seam ? (raw[length + i] ?? 0) * (1 - i / seam) : 0;
    const head = (raw[i] ?? 0) * (i < seam ? i / seam : 1);
    out[i] = head + tail;
  }
  return normalize(out, 0.5);
}

/** WAV PCM de 16 bits mono. */
export function encodeWav(samples: Float32Array, sampleRate = SAMPLE_RATE) {
  const bytes = new Uint8Array(44 + samples.length * 2);
  const view = new DataView(bytes.buffer);
  const text = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) bytes[offset + i] = value.charCodeAt(i);
  };
  text(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  text(8, 'WAVE');
  text(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, 'data');
  view.setUint32(40, samples.length * 2, true);
  samples.forEach((sample, i) => {
    const clamped = Math.max(-1, Math.min(1, sample));
    view.setInt16(44 + i * 2, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
  });
  return bytes;
}

export function wavDataUri(samples: Float32Array) {
  const bytes = encodeWav(samples);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return `data:audio/wav;base64,${btoa(binary)}`;
}
