import { defineConfig } from 'vite';
// base './' so the built site works from any folder (static hosting, itch.io, GitHub Pages...)
export default defineConfig({ base: './', build: { chunkSizeWarningLimit: 1500 } });
