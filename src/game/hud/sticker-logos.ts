import { siAstro, siGit, siNodedotjs, siPnpm, siReact, siTailwindcss, siThreedotjs, siTypescript, siVercel, siVitest } from 'simple-icons';

/*
 * Logo real de cada figurita del álbum (simple-icons, CC0; viewBox 24×24). Zustand y
 * Howler no tienen ícono en simple-icons: esas muestran su sigla.
 */
export const STICKER_LOGOS: Readonly<Record<string, { title: string; path: string }>> = {
  astro: siAstro,
  react: siReact,
  typescript: siTypescript,
  three: siThreedotjs,
  tailwind: siTailwindcss,
  vitest: siVitest,
  node: siNodedotjs,
  pnpm: siPnpm,
  git: siGit,
  vercel: siVercel,
};
