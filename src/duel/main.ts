import './duel.css';
import { room } from './room';

/** The combat test on its own page. The story game opens the same room from `mount.ts`. */
room(document).catch((err: unknown) => { document.querySelector('#menu')!.textContent = `The room did not load: ${String(err)}`; console.error(err); });
