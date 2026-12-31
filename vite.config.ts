import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

/** The game is one long script. Behind the page instead of in front of it, a slow phone has something to look at while it loads. */
const late: Plugin = { name: 'late-script', enforce: 'post', generateBundle(_, bundle) {
  for (const f of Object.values(bundle)) if (f.type === 'asset' && f.fileName.endsWith('.html')) { const s = String(f.source), a = s.indexOf('<script type="module"'), b = s.lastIndexOf('</script>') + 9, c = s.lastIndexOf('</body>'); if (a > 0 && a < c && b < c) f.source = `${s.slice(0, a)}${s.slice(b, c)}${s.slice(a, b)}\n${s.slice(c)}`; }
} };

/** The Snuffer's music is only fetched when he is met, and the page has a size limit, so the story game keeps it beside the page. */
const beside: Plugin = { name: 'fight-beside', enforce: 'post', config(c) { c.build!.assetsInlineLimit = (f) => !/duel[\\/]music/.test(f); }, outputOptions: (o) => ({ ...o, assetFileNames: 'fight/[name]-[hash][extname]' }) };

// `--mode single` inlines everything into one HTML file for easy sharing. `--mode room` does the same for the combat test room.
export default defineConfig(({ mode }) => ({
  base: './',
  test: { testTimeout: 30000 },
  plugins: mode === 'single' ? [viteSingleFile(), beside, late] : mode === 'room' ? [viteSingleFile(), late] : [],
  build: { outDir: mode === 'single' ? 'dist-single' : mode === 'room' ? 'dist-room' : 'dist', ...(mode === 'room' ? { rollupOptions: { input: 'combat.html' } } : {}), chunkSizeWarningLimit: 6000 },
}));
