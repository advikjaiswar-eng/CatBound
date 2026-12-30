import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

/** The game is one long script. Behind the page instead of in front of it, a slow phone has something to look at while it loads. */
const late: Plugin = { name: 'late-script', enforce: 'post', generateBundle(_, bundle) {
  for (const f of Object.values(bundle)) if (f.type === 'asset' && f.fileName.endsWith('.html')) { const s = String(f.source), a = s.indexOf('<script type="module"'), b = s.lastIndexOf('</script>') + 9, c = s.lastIndexOf('</body>'); if (a > 0 && a < c && b < c) f.source = `${s.slice(0, a)}${s.slice(b, c)}${s.slice(a, b)}\n${s.slice(c)}`; }
} };

// `--mode single` inlines everything into one HTML file for easy sharing. `--mode room` does the same for the combat test room.
export default defineConfig(({ mode }) => ({
  base: './',
  test: { testTimeout: 30000 },
  plugins: mode === 'single' || mode === 'room' ? [viteSingleFile(), late] : [],
  build: { outDir: mode === 'single' ? 'dist-single' : mode === 'room' ? 'dist-room' : 'dist', ...(mode === 'room' ? { rollupOptions: { input: 'combat.html' } } : {}), chunkSizeWarningLimit: 6000 },
}));
