// @ts-check
import { defineConfig } from 'astro/config';
import { fileURLToPath } from 'node:url';

import tailwindcss from '@tailwindcss/vite';

import react from '@astrojs/react';
import mdx from '@astrojs/mdx';
import clerk from '@clerk/astro';
import cloudflare from '@astrojs/cloudflare';
import sitemap from '@astrojs/sitemap';

// https://astro.build/config
export default defineConfig({
  site: 'https://celeslib.cloud',
  vite: {
    plugins: [tailwindcss()],
    resolve: {
      alias: [
        {
          find: 'astro/entrypoints/prerender',
          replacement: fileURLToPath(new URL('./node_modules/astro/dist/entrypoints/prerender.js', import.meta.url))
        },
        ...(process.argv.includes('build') ? [
          { find: /^node:fs$/, replacement: fileURLToPath(new URL('./src/lib/fs-stub.ts', import.meta.url)) },
          { find: /^node:fs\/promises$/, replacement: fileURLToPath(new URL('./src/lib/fs-stub.ts', import.meta.url)) },
          { find: /^fs$/, replacement: fileURLToPath(new URL('./src/lib/fs-stub.ts', import.meta.url)) },
          { find: /^fs\/promises$/, replacement: fileURLToPath(new URL('./src/lib/fs-stub.ts', import.meta.url)) }
        ] : [])
      ],
      dedupe: ['react', 'react-dom']
    },
    build: {
      rollupOptions: {
        output: {
          banner: "/* prevent-process-polyfill */"
        }
      }
    },
    ssr: {
      noExternal: ['@cloudflare/unenv-preset']
    }
  },
  server: {
    host: true,
    allowedHosts: true
  },

  integrations: [react(), mdx(), clerk(), sitemap()],
  output: 'server',
  adapter: cloudflare(),
  image: {
    service: { entrypoint: 'astro/assets/services/passthrough' },
    remotePatterns: [{ protocol: 'https' }]
  },
  security: {
    checkOrigin: true
  }
});
