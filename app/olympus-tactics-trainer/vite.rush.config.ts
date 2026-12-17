import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

/**
 * Post-processes the written standalone HTML after vite-plugin-singlefile
 * finishes inlining JS & CSS so it opens cleanly via double-click (file://)
 * or inside strict/offline HTML viewers.
 */
function hardenStandaloneHtml(fileName: string): Plugin {
  return {
    name: 'harden-standalone-html',
    closeBundle() {
      const target = path.resolve(__dirname, 'dist-standalone', fileName);
      if (!fs.existsSync(target)) return;
      let html = fs.readFileSync(target, 'utf8');

      // Remove dev-only file:// redirect script so the standalone file never self-redirects
      html = html.replace(/<script\b[^>]*data-dev-redirect[^>]*>[\s\S]*?<\/script>\s*/gi, () => '');

      // Strip crossorigin from inlined <style> tags
      html = html.replace(/<style\b([^>]*?)\s+crossorigin(?:="[^"]*")?([^>]*)>/gi, '<style$1$2>');

      // Extract the inlined Vite module script from <head>
      const scriptRegex = /<script\b[^>]*type="module"[^>]*>([\s\S]*?)<\/script>/i;
      const match = html.match(scriptRegex);
      if (match && match[1].trim().length > 0) {
        const safeCode = match[1]
          .replace(/<!--/g, '\\u003c!--')
          .replace(/-->/g, '--\\u003e')
          .replace(/<(\/?script)/gi, '\\u003c$1');

        html = html.replace(scriptRegex, () => '');
        const classicTag = `<script>(function(){${safeCode}})();</script>`;
        const bodyCloseIdx = html.lastIndexOf('</body>');
        if (bodyCloseIdx !== -1) {
          html = `${html.slice(0, bodyCloseIdx)}${classicTag}${html.slice(bodyCloseIdx)}`;
        } else {
          html += classicTag;
        }
        fs.writeFileSync(target, html, 'utf8');
      }
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    viteSingleFile({ removeViteModuleLoader: true }),
    hardenStandaloneHtml('puzzle-rush.html'),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },
  build: {
    outDir: 'dist-standalone',
    emptyOutDir: false,
    copyPublicDir: false,
    assetsInlineLimit: 100000000,
    cssCodeSplit: false,
    rollupOptions: {
      input: path.resolve(__dirname, 'puzzle-rush.html'),
      output: {
        inlineDynamicImports: true,
      },
    },
  },
});
