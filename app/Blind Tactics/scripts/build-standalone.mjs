import fs from 'node:fs';
import path from 'node:path';
import esbuild from 'esbuild';

/**
 * Compiles the exact same React + TypeScript + chess.js + embedded SVG pieces app
 * into ONE single self-contained standalone HTML file (`public/olympus-blind-tactics.html`)
 * using an inline minified IIFE script (works cleanly even when opened directly via file://!).
 */
const root = process.cwd();
const outHtmlPath = path.join(root, 'public', 'olympus-blind-tactics.html');
const distAssetsDir = path.join(root, 'dist', 'assets');

console.log('1/3 Reading compiled Tailwind CSS from dist/assets/...');
if (!fs.existsSync(distAssetsDir)) {
  throw new Error('dist/assets directory not found. Run `npm run build` first.');
}
const cssFiles = fs.readdirSync(distAssetsDir).filter((f) => f.endsWith('.css'));
if (cssFiles.length === 0) {
  throw new Error('No compiled CSS found in dist/assets/.');
}
const css = cssFiles
  .map((f) => fs.readFileSync(path.join(distAssetsDir, f), 'utf8'))
  .join('\n')
  .replace(/<\/style/gi, '<\\/style');

console.log('2/3 Bundling React app, chess.js, Lichess API client, and embedded SVG pieces as IIFE...');
const bundle = await esbuild.build({
  entryPoints: [path.join(root, 'src', 'main.tsx')],
  bundle: true,
  minify: true,
  format: 'iife',
  target: ['es2020'],
  jsx: 'automatic',
  loader: {
    '.css': 'empty',
  },
  define: {
    'process.env.NODE_ENV': '"production"',
  },
  write: false,
});
const js = bundle.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');

console.log('3/3 Writing public/olympus-blind-tactics.html...');
const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Olympus Blind Tactics — Standalone Chess Visualization Trainer</title>
    <meta name="description" content="Olympus Blind Tactics: fully standalone single-file blindfold chess tactics trainer powered directly by the free Lichess puzzle API with embedded SVG pieces, last/current position toggle, and dark/light modes." />
    <style>${css}</style>
    <script>
      window.__BLIND_TACTICS_STANDALONE__ = true;
      try {
        var s = JSON.parse(localStorage.getItem('blind_tactics_settings_v1') || '{}');
        if (s.theme === 'dark') document.documentElement.classList.add('dark');
      } catch (e) {}
    </script>
  </head>
  <body>
    <div id="root"></div>
    <script>${js}</script>
  </body>
</html>
`;

fs.mkdirSync(path.dirname(outHtmlPath), { recursive: true });
fs.writeFileSync(outHtmlPath, html, 'utf8');
const kb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1);
console.log(`Done! Standalone single HTML generated: public/olympus-blind-tactics.html (${kb} KB)`);
