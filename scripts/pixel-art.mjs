/*
 * Convierte las imágenes de art-src/ (logos reales y la foto del mural) a pixel art con
 * la paleta del juego y escribe src/game/world/city/pixel-art.generated.ts.
 *
 *   pnpm pixel-art              genera el módulo
 *   pnpm pixel-art --preview d  además guarda PNGs ampliados en la carpeta d
 *
 * Dos modos:
 * - "flat" (logos e ilustraciones): cada píxel de destino mira 8×8 muestras de la imagen,
 *   clasifica cada una al color de referencia más cercano y se queda con el que más
 *   aparece. Los trazos finos sobreviven con `thin`: basta esa fracción de muestras.
 * - "photo" (el mural): promedia, cuantiza a tokens y mezclas de dos tokens, se queda con
 *   los N colores más usados y limpia píxeles sueltos.
 *
 * Si Fer pasa una versión ya dibujada en pixel art, va con mode "flat" y el tamaño
 * nativo de la imagen.
 */
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = path.resolve(import.meta.dirname, '..');
const SRC = path.join(ROOT, 'art-src');
const OUT = path.join(ROOT, 'src/game/world/city/pixel-art.generated.ts');
const SAMPLES = 8;
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

const TOKENS = ['cream', 'sand', 'peach', 'sky', 'night', 'panel', 'line', 'pink', 'coral', 'orange', 'amber', 'teal', 'violet'];
const css = fs.readFileSync(path.join(ROOT, 'src/styles/global.css'), 'utf8');
const TOKEN_HEX = Object.fromEntries(
  TOKENS.map((t) => {
    const match = css.match(new RegExp(`--${t}:\\s*(#[0-9a-fA-F]{6})`));
    if (!match) throw new Error(`Falta el token ${t} en global.css`);
    return [t, match[1]];
  }),
);

const ARTS = [
  {
    name: 'MI_LAVADERO_LOGO',
    src: 'mi-lavadero.png',
    mode: 'flat',
    width: 128,
    thin: 0.28,
    classes: [
      { spec: 'cream', ref: '#FFFFFF' },
      { spec: '#2F6BF6', ref: '#2F6BF6' },
    ],
  },
  {
    name: 'TOCAPP_LOGO',
    src: 'tocapp.jpg',
    mode: 'flat',
    crop: { left: 130, top: 440, width: 815, height: 185 },
    width: 112,
    thin: 0.4,
    classes: [
      { spec: null, ref: '#7B2FF2' },
      { spec: 'cream', ref: '#FFFFFF' },
    ],
  },
  {
    name: 'BLUE_HOUR_LOGO',
    src: 'blue-hour.png',
    mode: 'flat',
    width: 132,
    thin: 0.32,
    classes: [{ spec: 'cream', ref: '#E8E8E8' }],
  },
  {
    name: 'DONTO_LOGO',
    src: 'donto.png',
    mode: 'flat',
    width: 120,
    thin: 0.25,
    // "DISTRIBUIDORA" queda afuera: a este tamaño se lee mejor con la fuente pixel del juego.
    classes: [
      { spec: '#3F6479', ref: '#3F6479' },
      { spec: null, ref: '#E9A06A' },
    ],
  },
  {
    name: 'PIP_MASCOT',
    src: 'pip.webp',
    mode: 'flat',
    crop: { left: 288, top: 226, width: 574, height: 618 },
    // Los íconos de usuarios del costado izquierdo no van.
    patches: [{ left: 160, top: 640, width: 140, height: 130, color: '#3D9F4A' }],
    height: 84,
    thin: 0.5,
    minComponent: 14,
    classes: [
      { spec: null, ref: '#3D9F4A' },
      { spec: '#1F5B2A', ref: '#1F5B2A', weight: 1.6 },
      { spec: '#3F8F35', ref: '#2F7A32' },
      { spec: '#7CC242', ref: '#86C73F' },
      { spec: '#B5DE4C', ref: '#B8E04A' },
      { spec: 'orange', ref: '#E27A35' },
      { spec: 'peach', ref: '#F0B07A' },
      { spec: 'cream', ref: '#EDEDEA' },
      { spec: 'sand', ref: '#BDB9B2' },
      { spec: 'night', ref: '#1A2A22', weight: 2 },
      { spec: 'coral', ref: '#E0452B' },
      { spec: 'amber', ref: '#F2B52B' },
      { spec: 'line', ref: '#7A3A1E', weight: 1.5 },
      { spec: 'sky', ref: '#3A7BE0' },
    ],
  },
  {
    name: 'MESSI_MURAL',
    src: 'mural-messi.png',
    mode: 'photo',
    // Sin el logo de YPF (queda afuera del recorte), la firma ni la terraza de la izquierda.
    patches: [
      { left: 60, top: 55, width: 56, height: 56, color: '#0E1C44' },
      { left: 60, top: 425, width: 60, height: 30, color: '#A9C7DF' },
    ],
    crop: { left: 74, top: 75, width: 261, height: 400 },
    width: 208,
    height: 319,
    colors: 20,
    saturation: 1.15,
    chromaWeight: 2,
    dither: 0.3,
  },
];

// ── color ────────────────────────────────────────────────────────────────────

const hexToRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const lin = (c) => {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};
function oklab([r8, g8, b8]) {
  const r = lin(r8);
  const g = lin(g8);
  const b = lin(b8);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}
const dist2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

function specRgb(spec) {
  if (spec.startsWith('#')) return hexToRgb(spec);
  const [a, b] = spec.split('+');
  const ra = hexToRgb(TOKEN_HEX[a]);
  if (!b) return ra;
  const rb = hexToRgb(TOKEN_HEX[b]);
  return ra.map((v, i) => Math.round((v + rb[i]) / 2));
}

// ── imagen ───────────────────────────────────────────────────────────────────

async function loadSource(art) {
  let input = path.join(SRC, art.src);
  if (art.patches) {
    const meta = await sharp(input).metadata();
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${meta.width}" height="${meta.height}">${art.patches
      .map((p) => `<rect x="${p.left}" y="${p.top}" width="${p.width}" height="${p.height}" fill="${p.color}"/>`)
      .join('')}</svg>`;
    input = await sharp(input).composite([{ input: Buffer.from(svg) }]).png().toBuffer();
  }
  let image = sharp(input).ensureAlpha();
  if (art.crop) image = image.extract(art.crop);
  else image = image.trim({ threshold: 20 });
  const trimmed = await image.png().toBuffer({ resolveWithObject: true });
  const { width: sw, height: sh } = trimmed.info;
  const width = art.width ?? Math.round((art.height * sw) / sh);
  const height = art.height ?? Math.round((art.width * sh) / sw);
  return { buffer: trimmed.data, width, height };
}

async function flat(art) {
  const { buffer, width, height } = await loadSource(art);
  const { data } = await sharp(buffer)
    .resize(width * SAMPLES, height * SAMPLES, { fit: 'fill', kernel: 'lanczos3' })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const refs = art.classes.map((c) => oklab(hexToRgb(c.ref)));
  const opaque = art.classes.map((c, i) => (c.spec === null ? -1 : i)).filter((i) => i >= 0);
  const pixels = new Int16Array(width * height).fill(-1);
  const counts = new Float64Array(art.classes.length);
  const sw = width * SAMPLES;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      counts.fill(0);
      let transparent = 0;
      for (let sy = 0; sy < SAMPLES; sy++) {
        for (let sx = 0; sx < SAMPLES; sx++) {
          const o = ((y * SAMPLES + sy) * sw + x * SAMPLES + sx) * 4;
          if (data[o + 3] < 128) {
            transparent++;
            continue;
          }
          const lab = oklab([data[o], data[o + 1], data[o + 2]]);
          let best = 0;
          let bestD = Infinity;
          refs.forEach((ref, i) => {
            const d = dist2(lab, ref);
            if (d < bestD) {
              bestD = d;
              best = i;
            }
          });
          if (art.classes[best].spec === null) transparent++;
          else counts[best] += 1;
        }
      }
      const total = SAMPLES * SAMPLES;
      const covered = total - transparent;
      if (covered / total < art.thin) continue;
      let best = -1;
      let bestScore = 0;
      for (const i of opaque) {
        const score = counts[i] * (art.classes[i].weight ?? 1);
        if (score > bestScore) {
          bestScore = score;
          best = i;
        }
      }
      pixels[y * width + x] = best;
    }
  }
  if (art.minComponent) removeSmallComponents(pixels, width, height, art.minComponent);
  // Índices de clase → índices de la lista de colores de salida (sin el fondo).
  const specs = [];
  const remap = art.classes.map((c) => {
    if (c.spec === null) return -1;
    if (!specs.includes(c.spec)) specs.push(c.spec);
    return specs.indexOf(c.spec);
  });
  for (let i = 0; i < pixels.length; i++) if (pixels[i] >= 0) pixels[i] = remap[pixels[i]];
  return { width, height, colors: specs, pixels };
}

function removeSmallComponents(pixels, width, height, min) {
  const seen = new Uint8Array(pixels.length);
  for (let start = 0; start < pixels.length; start++) {
    if (seen[start] || pixels[start] < 0) continue;
    const stack = [start];
    const component = [];
    seen[start] = 1;
    while (stack.length) {
      const i = stack.pop();
      component.push(i);
      const x = i % width;
      for (const n of [x > 0 ? i - 1 : -1, x < width - 1 ? i + 1 : -1, i - width, i + width]) {
        if (n < 0 || n >= pixels.length || seen[n] || pixels[n] < 0) continue;
        seen[n] = 1;
        stack.push(n);
      }
    }
    if (component.length < min) for (const i of component) pixels[i] = -1;
  }
}

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** k-means en OKLab, con arranque k-means++ de semilla fija: siempre da lo mismo. */
function kmeans(points, k, iterations) {
  let seed = 12345;
  const random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 0x100000000);
  const centers = [points[Math.floor(random() * points.length)]];
  const d = new Float64Array(points.length).fill(Infinity);
  while (centers.length < k) {
    let sum = 0;
    points.forEach((pt, i) => {
      d[i] = Math.min(d[i], dist2(pt, centers[centers.length - 1]));
      sum += d[i];
    });
    let target = random() * sum;
    let pick = 0;
    while (pick < points.length - 1 && (target -= d[pick]) > 0) pick++;
    centers.push(points[pick]);
  }
  const assign = new Int32Array(points.length);
  for (let it = 0; it < iterations; it++) {
    points.forEach((pt, i) => {
      let best = 0;
      let bestD = Infinity;
      centers.forEach((c, j) => {
        const dd = dist2(pt, c);
        if (dd < bestD) {
          bestD = dd;
          best = j;
        }
      });
      assign[i] = best;
    });
    const sums = centers.map(() => [0, 0, 0, 0]);
    points.forEach((pt, i) => {
      const s = sums[assign[i]];
      s[0] += pt[0];
      s[1] += pt[1];
      s[2] += pt[2];
      s[3]++;
    });
    sums.forEach((s, j) => {
      if (s[3]) centers[j] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]];
    });
  }
  return centers;
}

async function photo(art) {
  const { buffer, width, height } = await loadSource(art);
  const { data } = await sharp(buffer)
    .median(3)
    .modulate({ saturation: art.saturation ?? 1 })
    .resize(width, height, { fit: 'fill', kernel: 'mitchell' })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const candidates = [...TOKENS];
  for (let i = 0; i < TOKENS.length; i++) for (let j = i + 1; j < TOKENS.length; j++) candidates.push(`${TOKENS[i]}+${TOKENS[j]}`);
  const labs = candidates.map((spec) => oklab(specRgb(spec)));
  // El tono pesa más que la luz: un azul oscuro no tiene que terminar gris.
  const chroma = art.chromaWeight ?? 1;
  const weighted = (a, b) => (a[0] - b[0]) ** 2 + chroma * ((a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2);
  const source = [];
  for (let i = 0; i < width * height; i++) source.push(oklab([data[i * 3], data[i * 3 + 1], data[i * 3 + 2]]));
  const nearest = (lab, allowed) => {
    let best = allowed[0];
    let bestD = Infinity;
    for (const c of allowed) {
      const dd = weighted(lab, labs[c]);
      if (dd < bestD) {
        bestD = dd;
        best = c;
      }
    }
    return best;
  };
  // Colores representativos de la imagen, cada uno llevado al token o mezcla más cercano.
  const all = candidates.map((_, i) => i);
  const chosen = [...new Set(kmeans(source, art.colors, 12).map((center) => nearest(center, all)))];
  const dither = DITHER_OVERRIDE ?? art.dither ?? 0;
  const pixels = new Int16Array(width * height);
  source.forEach((lab, i) => {
    const first = nearest(lab, chosen);
    let index = chosen.indexOf(first);
    if (dither > 0) {
      const second = nearest(lab, chosen.filter((c) => c !== first));
      const a = labs[first];
      const b = labs[second];
      const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const len = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2;
      const t = len > 0 ? ((lab[0] - a[0]) * ab[0] + (lab[1] - a[1]) * ab[1] + (lab[2] - a[2]) * ab[2]) / len : 0;
      const x = i % width;
      const y = Math.floor(i / width);
      const threshold = 0.5 + (((BAYER4[(y % 4) * 4 + (x % 4)] + 0.5) / 16) - 0.5) * dither;
      if (t > threshold) index = chosen.indexOf(second);
    }
    pixels[i] = index;
  });
  // Píxeles sueltos: si los cuatro vecinos coinciden entre sí y no con él, toma su color.
  const copy = pixels.slice();
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const n = [copy[i - 1], copy[i + 1], copy[i - width], copy[i + width]];
      if (n.every((v) => v === n[0]) && n[0] !== copy[i]) pixels[i] = n[0];
    }
  }
  return { width, height, colors: chosen.map((c) => candidates[c]), pixels };
}

// ── salida ───────────────────────────────────────────────────────────────────

function encode(pixels) {
  let out = '';
  let i = 0;
  while (i < pixels.length) {
    let j = i + 1;
    while (j < pixels.length && pixels[j] === pixels[i]) j++;
    const count = j - i;
    out += (pixels[i] < 0 ? '.' : ALPHABET[pixels[i]]) + (count > 1 ? count : '');
    i = j;
  }
  return out;
}

async function preview(dir, name, result) {
  const scale = 4;
  const { width, height, colors, pixels } = result;
  const rgb = colors.map(specRgb);
  const raw = Buffer.alloc(width * height * 4);
  pixels.forEach((c, i) => {
    if (c < 0) return;
    raw.set([...rgb[c], 255], i * 4);
  });
  await sharp(raw, { raw: { width, height, channels: 4 } })
    .resize(width * scale, height * scale, { kernel: 'nearest' })
    .flatten({ background: '#1a0f2e' })
    .png()
    .toFile(path.join(dir, `${name}.png`));
}

const argValue = (flag) => {
  const index = process.argv.indexOf(flag);
  return index >= 0 ? process.argv[index + 1] : null;
};
const previewDir = argValue('--preview');
if (previewDir) fs.mkdirSync(previewDir, { recursive: true });
/** Para probar el tramado de las fotos sin tocar la configuración: --dither 0.8 */
const DITHER_OVERRIDE = argValue('--dither') === null ? null : Number(argValue('--dither'));

// La foto del mural no está en el repo: si falta una imagen, se conserva lo generado antes.
const previous = new Map();
if (fs.existsSync(OUT)) {
  for (const block of fs.readFileSync(OUT, 'utf8').split(/\n(?=export const )/).slice(1)) {
    const name = block.match(/^export const (\w+)/)?.[1];
    if (name) previous.set(name, block.trimEnd());
  }
}

let module = `// Generado por scripts/pixel-art.mjs a partir de art-src/ ("pnpm pixel-art"). No editar a mano.\nimport type { PixelArt } from './pixel-art';\n`;
for (const art of ARTS) {
  if (!fs.existsSync(path.join(SRC, art.src))) {
    const kept = previous.get(art.name);
    if (!kept) throw new Error(`Falta art-src/${art.src} y no hay una versión generada de ${art.name}`);
    module += `\n${kept}\n`;
    console.log(`${art.name}: sin art-src/${art.src}, queda la versión anterior`);
    continue;
  }
  const result = art.mode === 'photo' ? await photo(art) : await flat(art);
  if (result.colors.length > ALPHABET.length) throw new Error(`${art.name}: demasiados colores`);
  module += `\nexport const ${art.name}: PixelArt = {\n  width: ${result.width},\n  height: ${result.height},\n  colors: ${JSON.stringify(result.colors)},\n  data: '${encode(result.pixels)}',\n};\n`;
  if (previewDir) await preview(previewDir, art.name, result);
  console.log(`${art.name}: ${result.width}×${result.height}, ${result.colors.length} colores`);
}
fs.writeFileSync(OUT, module);
