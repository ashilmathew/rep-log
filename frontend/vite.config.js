import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';

// Stamps a unique version into sw.js so every deploy shows the "Update now" prompt.
const swVersion = () => {
  let outDir = 'dist';
  return {
    name: 'sw-version',
    apply: 'build',
    configResolved(c) { outDir = path.resolve(c.root, c.build.outDir); },
    closeBundle() {
      const p = path.join(outDir, 'sw.js');
      if (!fs.existsSync(p)) return;
      // Everything the app needs offline: scripts (the 3D viewer included), styles and the Latin fonts.
      const dir = path.join(outDir, 'assets');
      const assets = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => (/\.(js|css)$/.test(f) && !/^formcheck-/.test(f)) || /-latin-\d+-normal-.*\.woff2$/.test(f)).map((f) => '/assets/' + f) : [];
      fs.writeFileSync(p, fs.readFileSync(p, 'utf8').replace('__BUILD__', Date.now().toString(36)).replace('"__ASSETS__"', JSON.stringify(assets)));
    },
  };
};

export default defineConfig({ plugins: [react(), swVersion()] });
