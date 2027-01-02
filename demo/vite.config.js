// Builds the offline prototype: the real app in one HTML file, with the mock
// backend and sample data inlined ahead of the app bundle.
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';
import fs from 'fs';
import path from 'path';

const here = path.dirname(new URL(import.meta.url).pathname);
const data = fs.readFileSync(path.join(here, 'data.json'), 'utf8');
const mock = fs.readFileSync(path.join(here, 'mock.js'), 'utf8');

export default defineConfig({
  root: path.join(here, '..'),
  base: './',
  plugins: [
    react(),
    viteSingleFile(),
    {
      name: 'inject-demo-backend',
      transformIndexHtml(html) {
        const tag = `<script>window.__DEMO_DATA__=${data};\n${mock}</script>`;
        return html.replace('<head>', `<head>\n${tag}\n`);
      },
    },
  ],
  build: { outDir: path.join(here, 'dist'), emptyOutDir: true },
});
