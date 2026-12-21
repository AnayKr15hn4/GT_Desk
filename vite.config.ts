import { fileURLToPath, URL } from 'node:url';

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/**
 * Starts the three things the first screen waits on as soon as the HTML arrives, instead of after
 * the app has run: the map library (loaded on demand, so the browser can't see it coming), the
 * map's worker, and the Latin Archivo font the hero headline is set in.
 */
function preloadFirstScreen(): Plugin {
  return {
    name: 'gametime-preload-first-screen',
    apply: 'build',
    transformIndexHtml(_html, ctx) {
      const files = Object.keys(ctx.bundle ?? {});
      const find = (pattern: RegExp) => files.find((f) => pattern.test(f));
      const tags: { tag: string; attrs: Record<string, string | boolean>; injectTo: 'head' }[] = [];
      const map = find(/^assets\/maplibre-gl-[\w-]+\.js$/);
      const worker = find(/^assets\/maplibre-gl-worker-[\w-]+\.mjs$/);
      const font = find(/^assets\/archivo-latin-wdth-normal-[\w-]+\.woff2$/);
      if (map) tags.push({ tag: 'link', attrs: { rel: 'modulepreload', href: `/${map}`, crossorigin: true }, injectTo: 'head' });
      if (worker) tags.push({ tag: 'link', attrs: { rel: 'modulepreload', href: `/${worker}`, crossorigin: true }, injectTo: 'head' });
      if (font) tags.push({ tag: 'link', attrs: { rel: 'preload', href: `/${font}`, as: 'font', type: 'font/woff2', crossorigin: true }, injectTo: 'head' });
      return tags;
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), preloadFirstScreen()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: { port: 5180 },
  // MapLibre 6 starts its web worker from a file next to its own module (new URL(..., import.meta.url)).
  // Pre-bundling moves the module into .vite/deps and breaks that path, so it is served as is.
  optimizeDeps: { exclude: ['maplibre-gl'] },
  build: {
    // MapLibre is large on its own and loads with the first map, not with the shell.
    chunkSizeWarningLimit: 1600,
    rolldownOptions: {
      output: {
        // Libraries go in files of their own. They change far less often than the app, so after
        // a deploy the browser keeps them cached and only fetches the app's own code again.
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|react-router|scheduler)[\\/]/, priority: 30 },
            { name: 'supabase', test: /node_modules[\\/]@supabase[\\/]/, priority: 20 },
            { name: 'motion', test: /node_modules[\\/](motion|motion-dom|motion-utils|framer-motion)[\\/]/, priority: 20 },
            { name: 'gsap', test: /node_modules[\\/](gsap|@gsap)[\\/]/, priority: 20 },
            { name: 'anime', test: /node_modules[\\/]animejs[\\/]/, priority: 20 },
            { name: 'vendor', test: /node_modules[\\/](@tanstack|zustand|date-fns|date-fns-tz|lenis|clsx)[\\/]/, priority: 10 },
          ],
        },
      },
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
