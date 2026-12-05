// @ts-check
import { defineConfig } from 'astro/config';
import { fileURLToPath } from 'node:url';

import tailwindcss from '@tailwindcss/vite';

import react from '@astrojs/react';
import clerk from '@clerk/astro';
import cloudflare from '@astrojs/cloudflare';

// Clerk joins the build only when a publishable key is configured. Without it
// the app runs in local mode and identity comes from a dev session cookie, so an
// empty .env still produces a working build.
// The integration reads PUBLIC_CLERK_PUBLISHABLE_KEY from the environment itself,
// so it takes no arguments here.
const clerkKey = (process.env.PUBLIC_CLERK_PUBLISHABLE_KEY || '').trim();
const integrations = [react(), ...(clerkKey ? [clerk()] : [])];

// A localhost PUBLIC_SITE_URL is not a canonical origin: it is the local-first
// default. Treating it as "no site configured" lets the three call sites fall
// back to the request origin, so a tunnel or a LAN address renders its own
// absolute URLs instead of leaking http://localhost:4321 into og:url, the
// sitemap and the canonical link.
const configuredSite = (process.env.PUBLIC_SITE_URL || '').trim();
const isLocalOrigin = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?\/?$/.test(configuredSite);
const site = configuredSite && !isLocalOrigin ? configuredSite : undefined;

// https://astro.build/config
export default defineConfig({
  site,
  vite: {
    plugins: [tailwindcss()],
    resolve: {
      alias: [
        {
          find: 'astro/entrypoints/prerender',
          replacement: fileURLToPath(new URL('./node_modules/astro/dist/entrypoints/prerender.js', import.meta.url))
        }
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

  integrations,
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
