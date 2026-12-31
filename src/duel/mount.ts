import css from './duel.css?inline';
import { room, type Host } from './room';

/**
 * Puts the fight over another page. It gets a tree of its own, so neither page's styles or names reach the other,
 * but it is the same code the combat test runs: same clock, same moves, same sounds.
 */
export async function mount(host: Host) {
  const box = document.createElement('div'); box.id = 'duel'; box.style.cssText = 'position:absolute;inset:0;z-index:40;background:#07060d;touch-action:none';
  const root = box.attachShadow({ mode: 'open' }); root.innerHTML = `<style>${css}</style><canvas id="view" tabindex="0" aria-label="The fight"></canvas><div id="hud" class="off"></div><div id="menu"></div>`;
  (document.querySelector('#app') ?? document.body).append(box);
  try { const r = await room(root, host); return { ...r, lab: r, box, close() { r.close(); box.remove(); } }; } catch (err) { box.remove(); throw err; }
}
