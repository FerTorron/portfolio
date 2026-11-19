import {
  siAstro,
  siExpo,
  siExpress,
  siGit,
  siGithubactions,
  siGo,
  siGooglecloud,
  siGraphql,
  siModelcontextprotocol,
  siNextdotjs,
  siNodedotjs,
  siOpenapiinitiative,
  siOpenrouter,
  siPostgresql,
  siPrisma,
  siPython,
  siReact,
  siStorybook,
  siStripe,
  siSupabase,
  siTailwindcss,
  siTypescript,
  siVercel,
  siVitest,
  type SimpleIcon,
} from 'simple-icons';

/*
 * Íconos de las tecnologías (viewBox 24×24). Los que tienen logo usan Simple Icons
 * (CC0, relleno con currentColor); los conceptos sin marca (LLMs, tool calling,
 * embeddings, OAuth...) usan un dibujo de línea propio.
 */
const LOGOS: Record<string, SimpleIcon> = {
  react: siReact,
  expo: siExpo,
  next: siNextdotjs,
  typescript: siTypescript,
  astro: siAstro,
  tailwind: siTailwindcss,
  storybook: siStorybook,
  node: siNodedotjs,
  express: siExpress,
  api: siOpenapiinitiative,
  graphql: siGraphql,
  prisma: siPrisma,
  postgres: siPostgresql,
  supabase: siSupabase,
  card: siStripe,
  python: siPython,
  go: siGo,
  cloud: siGooglecloud,
  vercel: siVercel,
  ci: siGithubactions,
  git: siGit,
  vitest: siVitest,
  mcp: siModelcontextprotocol,
  router: siOpenrouter,
};

const LINEAS: Record<string, string> = {
  react:
    '<circle cx="12" cy="12" r="2.4" fill="currentColor" stroke="none"/><ellipse cx="12" cy="12" rx="10.4" ry="4.2"/><ellipse cx="12" cy="12" rx="10.4" ry="4.2" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="10.4" ry="4.2" transform="rotate(120 12 12)"/>',
  next: '<circle cx="12" cy="12" r="9.2"/><path d="M8.4 16.2V7.8l7.2 8.4"/><path d="M15.4 7.8v5"/>',
  astro: '<path d="M12 3l7.4 17H4.6z"/><path d="M9 15h6"/>',
  typescript: '<rect x="3" y="3" width="18" height="18"/><path d="M7 9h7M10.5 9v8"/>',
  zustand: '<path d="M4 16c4-10 12-10 16 0"/><circle cx="9.5" cy="12" r="1.8"/><circle cx="14.5" cy="12" r="1.8"/>',
  tailwind: '<path d="M3 13c3-7 6-7 9-3s6 4 9-3"/><path d="M3 19c3-7 6-7 9-3s6 4 9-3"/>',
  storybook: '<path d="M5.5 3h13v18l-6.5-3.6L5.5 21z"/>',
  vitest: '<path d="M4.5 6l7.5 13L19.5 6"/><path d="M9 6h6"/>',
  vite: '<path d="M3.6 5.4L12 19.6l8.4-14.2z"/>',
  node: '<path d="M12 2.8l8.4 4.6v9.2L12 21.2 3.6 16.6V7.4z"/>',
  express: '<path d="M3 12h13"/><path d="M12.5 7.5L17 12l-4.5 4.5"/><path d="M21 5v14"/>',
  graphql:
    '<path d="M12 3.4l7.4 4.3v8.6L12 20.6l-7.4-4.3V7.7z"/><circle cx="12" cy="3.4" r="1.5" fill="currentColor" stroke="none"/><circle cx="19.4" cy="7.7" r="1.5" fill="currentColor" stroke="none"/><circle cx="19.4" cy="16.3" r="1.5" fill="currentColor" stroke="none"/><circle cx="12" cy="20.6" r="1.5" fill="currentColor" stroke="none"/><circle cx="4.6" cy="16.3" r="1.5" fill="currentColor" stroke="none"/><circle cx="4.6" cy="7.7" r="1.5" fill="currentColor" stroke="none"/>',
  prisma: '<path d="M6.5 19.5l6.5-15 4.5 13z"/><path d="M6.5 19.5l11-2"/>',
  postgres:
    '<ellipse cx="12" cy="6" rx="7.4" ry="2.8"/><path d="M4.6 6v12c0 1.6 3.3 2.8 7.4 2.8s7.4-1.2 7.4-2.8V6"/><path d="M4.6 12c0 1.6 3.3 2.8 7.4 2.8s7.4-1.2 7.4-2.8"/>',
  pgvector: '<path d="M4 20L20 4"/><path d="M14 4h6v6"/><circle cx="7" cy="17" r="2.2"/>',
  go: '<path d="M3 10h5.5M3 14h5.5"/><circle cx="15" cy="12" r="5.6"/>',
  python: '<path d="M9 4.2h4a3 3 0 013 3v3H8a3 3 0 00-3 3v2"/><path d="M15 19.8h-4a3 3 0 01-3-3v-3h8a3 3 0 003-3v-2"/>',
  cloud: '<path d="M7 18h10a3.8 3.8 0 000-7.6A5.8 5.8 0 005.6 9A3.4 3.4 0 006 18z"/>',
  cloudrun: '<rect x="3" y="8.4" width="18" height="8.4" rx="4"/><path d="M10 12.6h4"/>',
  git: '<circle cx="6" cy="6" r="2.2"/><circle cx="6" cy="18" r="2.2"/><circle cx="18" cy="12" r="2.2"/><path d="M6 8.2v7.6M8.2 6h4.3a3 3 0 013 3v.8"/>',
  oauth: '<rect x="4.4" y="10.4" width="15.2" height="9.2" rx="1.6"/><path d="M8 10.4V7.6a4 4 0 018 0v2.8"/>',
  mcp: '<path d="M4 18V7.5l4 5 4-5 4 5 4-5V18"/>',
  llm: '<path d="M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9-1.9 5.1-1.9-5.1L5 10.5l5.1-1.9z"/><path d="M18.5 15.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>',
  tool: '<path d="M14.6 4.2a4.4 4.4 0 00-5.4 5.6L3.6 15.4a2 2 0 002.8 2.8l5.6-5.6a4.4 4.4 0 005.6-5.4l-2.6 2.6-2.4-.4-.4-2.4z"/>',
  router: '<circle cx="5" cy="12" r="2.2"/><path d="M7.2 12h4.6"/><path d="M11.8 12l4.4-5.2h2.6M11.8 12l4.4 5.2h2.6M11.8 12h7"/>',
  terminal: '<rect x="3" y="4.4" width="18" height="15.2" rx="1.4"/><path d="M7 9.4l3 2.6-3 2.6M12.4 15h4.6"/>',
  api: '<path d="M8.6 4.4c-2.4 0-2.4 1.6-2.4 3.4s-.6 3.4-2.2 4.2c1.6.8 2.2 2.4 2.2 4.2s0 3.4 2.4 3.4"/><path d="M15.4 4.4c2.4 0 2.4 1.6 2.4 3.4s.6 3.4 2.2 4.2c-1.6.8-2.2 2.4-2.2 4.2s0 3.4-2.4 3.4"/>',
  supabase: '<path d="M13.4 2.8L4.6 13.6h7.2l-1.2 7.6 8.8-10.8h-7.2z"/>',
  card: '<rect x="3" y="5.6" width="18" height="12.8" rx="1.6"/><path d="M3 9.8h18M6.6 14.6h4"/>',
  vercel: '<path d="M12 4.4l8.6 15H3.4z"/>',
  ci: '<path d="M19.4 9.4A7.6 7.6 0 005.8 7.2"/><path d="M5 3.8v3.8h3.8"/><path d="M4.6 14.6a7.6 7.6 0 0013.6 2.2"/><path d="M19 20.2v-3.8h-3.8"/>',
  check: '<rect x="3.6" y="3.6" width="16.8" height="16.8" rx="1.6"/><path d="M8 12.2l2.8 2.8L16.4 9"/>',
};

const GENERICO = '<circle cx="12" cy="12" r="3.2"/>';

export interface Icono {
  /** Contenido del <svg>. */
  svg: string;
  /** Logo relleno (Simple Icons) o dibujo de línea. */
  relleno: boolean;
}

export function icono(clave: string | undefined): Icono {
  const logo = clave ? LOGOS[clave] : undefined;
  if (logo) return { svg: `<path d="${logo.path}"/>`, relleno: true };
  return { svg: (clave && LINEAS[clave]) || GENERICO, relleno: false };
}
