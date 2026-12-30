import type { Hands, Binds, Job } from './hands';
import { BINDS, JOBS, nameOf } from './hands';
import type { Sound } from './sound';

/** Lists every control and lets each be changed. Two keys or buttons, and one on the pad. */
export function controls(menu: HTMLElement, hands: Hands, settings: { binds: Binds }, apply: () => void, back: () => void) {
  let at: [Job, number] | null = null, say = '';
  const show = () => {
    menu.innerHTML = `<div class="card"><h1>Controls</h1><p>${say || 'Choose one, then press the key or button you want. Escape leaves it as it was.'}</p><div class="binds-list"><div class="head"><span></span><span>Key or mouse</span><span>Another</span><span>Gamepad</span></div>${JOBS.map(([j, n]) => `<div><span>${n}</span>${[0, 1, 2].map((i) => `<button data-j="${j}" data-i="${i}" class="${at?.[0] === j && at[1] === i ? 'on' : ''}">${at?.[0] === j && at[1] === i ? 'Press it now' : nameOf(settings.binds[j][i] ?? '')}</button>`).join('')}</div>`).join('')}</div><div class="row"><button class="done">Done</button><button class="reset plain">Put them all back</button></div></div>`;
    for (const b of menu.querySelectorAll<HTMLButtonElement>('[data-j]')) b.onclick = (e) => { e.stopPropagation(); say = ''; at = [b.dataset.j as Job, Number(b.dataset.i)]; show(); hands.catch = take; };
    menu.querySelector<HTMLButtonElement>('.done')!.onclick = (e) => { e.stopPropagation(); back(); }; menu.querySelector<HTMLButtonElement>('.reset')!.onclick = (e) => { e.stopPropagation(); settings.binds = structuredClone(BINDS); say = ''; apply(); show(); };
  };
  const take = (code: string) => {
    const [job, i] = at!; if (code === 'Escape') { at = null; hands.catch = null; show(); return; }
    if (code.startsWith('Pad') !== (i === 2)) { say = i === 2 ? 'That column is for the gamepad. Press a button on it.' : 'That column is for the keyboard and mouse.'; show(); return; }
    // Taken already: the two change places, so nothing is ever left with no way to do it.
    const old = settings.binds[job][i] ?? ''; for (const [j, n] of JOBS) { const k = settings.binds[j].indexOf(code); if (k >= 0 && !(j === job && k === i)) { settings.binds[j][k] = old; say = `${nameOf(code)} was "${n}". They have changed places.`; } }
    settings.binds[job][i] = code; at = null; hands.catch = null; apply(); show();
  };
  show(); menu.querySelector<HTMLButtonElement>('.done')!.focus();
}

const GAP = 600, SKIP = 4, TAPS = 12;
/**
 * Plays an even beat with a ring that closes on it. The middle one of how late the taps were is how far behind this screen and
 * these speakers run, so parries are counted as pressed that much sooner.
 */
export function calibrate(menu: HTMLElement, hands: Hands, sound: Sound, settings: { offset: number }, apply: () => void, back: () => void) {
  menu.innerHTML = '<div class="card"><h1>Tap to the beat</h1><p>Tap your parry button each time the ring closes and the lid clinks. The first few do not count. Any key or button works.</p><div class="beat"><i class="dot"></i><i class="close"></i></div><p class="tally"></p><div class="row"><button class="stop plain" data-free>Leave it as it is</button></div></div>';
  const ring = menu.querySelector<HTMLElement>('.close')!, dot = menu.querySelector<HTMLElement>('.dot')!, tally = menu.querySelector<HTMLElement>('.tally')!, off: number[] = [], start = performance.now() + 1500; let n = 0, live = true;
  sound.wake(); sound.sleep(false);
  const stop = () => { live = false; hands.catch = null; sound.sleep(true); }, bt = menu.querySelector<HTMLButtonElement>('.stop')!; bt.onclick = (e) => { e.stopPropagation(); stop(); back(); };
  hands.catch = (code, time) => {
    if (code === 'Escape') { stop(); back(); return; } const k = Math.round((time - start) / GAP); if (k < SKIP) return; off.push(time - start - k * GAP); tally.textContent = `${off.length} of ${TAPS}`; if (off.length < TAPS) return;
    stop(); const s = [...off].sort((a, b) => a - b), mid = (s[5]! + s[6]!) / 2, spread = s[9]! - s[2]!, want = Math.max(-60, Math.min(60, Math.round(mid / 5) * 5)), rough = spread > 90;
    tally.textContent = rough ? `Your taps were ${Math.round(spread)} ms apart from each other, too uneven to trust. Try again, or set it by hand.` : `You tapped ${Math.abs(Math.round(mid))} ms ${mid >= 0 ? 'after' : 'before'} the beat, usually. ${want === 0 ? 'No offset needed.' : `Parries will count as pressed ${Math.abs(want)} ms ${want > 0 ? 'sooner' : 'later'}.`}`;
    const row = menu.querySelector<HTMLElement>('.row')!, use = Object.assign(document.createElement('button'), { textContent: rough ? 'Try again' : 'Use this' }); use.onclick = (e) => { e.stopPropagation(); if (rough) { calibrate(menu, hands, sound, settings, apply, back); return; } settings.offset = want; apply(); back(); }; row.prepend(use); use.focus();
  };
  const frame = () => {
    if (!live || !ring.isConnected) return; requestAnimationFrame(frame); const now = performance.now(), k = (now - start) / GAP;
    // Each clink is booked a little ahead, so a slow frame cannot move it.
    while (start + n * GAP - now < 250) { const wait = (start + n * GAP - now) / 1000; if (wait > 0) sound.beat(wait, n % 4 === 0); n++; }
    const u = k - Math.floor(k); ring.style.scale = String(k < -1 ? 4 : 1 + 3 * (1 - u)); dot.classList.toggle('on', k >= 0 && u < 0.16);
  }; frame();
}
