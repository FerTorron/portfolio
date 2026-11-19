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
    // En dev, Vite descubría las dependencias del juego recién al abrir /vice-aires y las
    // reempaquetaba a mitad de la carga: la isla pedía la versión vieja (504 "Outdated
    // Optimize Dep") y el juego no cargaba nunca. Se empaquetan todas al arrancar.
    optimizeDeps: {
      include: [
        'three',
        'three/addons/utils/BufferGeometryUtils.js',
        'three/addons/postprocessing/EffectComposer.js',
        'three/addons/postprocessing/RenderPixelatedPass.js',
        'three/addons/postprocessing/OutputPass.js',
        'howler',
        'zustand',
        'zustand/vanilla',
        'simple-icons',
        'lil-gui',
        'react',
        'react-dom',
        'react-dom/client',
        'react/jsx-runtime',
        'react/jsx-dev-runtime',
      ],
    },
  },
});
