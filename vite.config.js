import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import fs from 'fs';

// The push service worker is a plain file in public/, so Vite does not fill in its
// environment variables. This puts the VITE_FIREBASE_* values into it.
function firebaseServiceWorker(env) {
  const FILE = 'firebase-messaging-sw.js';
  const fill = (text) => text.replace(/%(VITE_FIREBASE_[A-Z_]+)%/g, (_, name) => env[name] || '');
  let outDir;
  return {
    name: 'firebase-service-worker',
    configResolved(config) { outDir = path.resolve(config.root, config.build.outDir); },
    configureServer(server) {
      server.middlewares.use(`/${FILE}`, (_req, res) => {
        res.setHeader('Content-Type', 'application/javascript');
        res.end(fill(fs.readFileSync(path.resolve(__dirname, 'public', FILE), 'utf8')));
      });
    },
    closeBundle() {
      const file = path.join(outDir, FILE);
      if (fs.existsSync(file)) fs.writeFileSync(file, fill(fs.readFileSync(file, 'utf8')));
    },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), firebaseServiceWorker(loadEnv(mode, __dirname, 'VITE_'))],
  resolve: {
    alias: { '@': path.resolve(__dirname, 'src') },
  },
  server: {
    port: 3000,
    open: true,
  },
  build: {
    outDir: 'build',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          firebase:  ['firebase/app', 'firebase/firestore', 'firebase/messaging'],
          vendor:    ['react', 'react-dom'],
          motion:    ['framer-motion'],
        },
      },
    },
  },
}));
