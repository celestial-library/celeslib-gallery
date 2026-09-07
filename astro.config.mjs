// @ts-check
import { defineConfig } from 'astro/config';
import { fileURLToPath } from 'node:url';

import tailwindcss from '@tailwindcss/vite';

import react from '@astrojs/react';

import vercel from '@astrojs/vercel';

import mdx from '@astrojs/mdx';

import clerk from '@clerk/astro';

// https://astro.build/config
export default defineConfig({
  vite: {
    plugins: [tailwindcss()],
    resolve: {
      alias: {
        // Work around Rollup resolution on Windows not finding the bundled Astro prerender entry.
        'astro/entrypoints/prerender': fileURLToPath(
          new URL('./node_modules/astro/dist/entrypoints/prerender.js', import.meta.url)
        )
      }
    }
  },
server: {
    host: true,
    allowedHosts: true
  },

  integrations: [react(), mdx(), clerk()],
  output: 'server',
  adapter: vercel(),
  security: {
    checkOrigin: false
  }
});
