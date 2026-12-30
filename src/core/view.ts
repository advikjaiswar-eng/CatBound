import { PHONE } from './device';

/**
 * The size and shape of the game on the glass. A phone with its rotation locked still says it is upright when it is held
 * sideways, so for "Always sideways" the page is drawn a quarter turn round, and fingers are turned back to match.
 */
export const VIEW = { w: 1, h: 1, turned: false, swap: false };

export function measure(touch: boolean, wide: boolean, swap: boolean) {
  const turned = touch && PHONE && wide && innerHeight > innerWidth, w = turned ? innerHeight : innerWidth, h = turned ? innerWidth : innerHeight;
  const changed = turned !== VIEW.turned || w !== VIEW.w || h !== VIEW.h || swap !== VIEW.swap;
  Object.assign(VIEW, { w, h, turned, swap });
  const root = document.documentElement.style, on = document.body.classList; root.setProperty('--vw', `${w / 100}px`); root.setProperty('--vh', `${h / 100}px`);
  on.toggle('turned', turned); on.toggle('swap', touch && swap); on.toggle('tall', h > w); on.toggle('narrow', w <= 700); on.toggle('short', h <= 520);
  return changed;
}
/** Where a finger is, as the game sees it. */
export const local = (e: { clientX: number; clientY: number }) => (VIEW.turned ? { x: e.clientY, y: VIEW.h - e.clientX } : { x: e.clientX, y: e.clientY });
