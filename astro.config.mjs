// @ts-check
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';

// https://astro.build/config
export default defineConfig({
  site: 'https://fertorron.vercel.app',
  integrations: [react()],
  // La barra de desarrollo de Astro queda abajo al centro, justo encima del prompt
  // del juego, y se queda con los clicks.
  devToolbar: { enabled: false },
  vite: {
    plugins: [tailwindcss()],
  },
});
