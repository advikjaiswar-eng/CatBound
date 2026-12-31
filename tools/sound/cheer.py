"""The town, heard from the top of the mountain (src/duel/dirge.ts plays it). Real recordings of real crowds, CC0, from the FSD50K mirror of
Freesound on Hugging Face. Nothing here is generated: they are cut, laid over each other, and put a long way off.
usage: cheer.py <cache folder> <folder with FSD50K dev.csv eval.csv dev.json eval.json>
Writes src/duel/music/{cheer,hush}.mp3 and adds its own lines to SOUND-CREDITS.md. Run it after cut.py and water.py."""
import sys, os, csv, json, subprocess, numpy as np
from concurrent.futures import ThreadPoolExecutor
cache, meta = sys.argv[1:3]; SR = 44100; os.makedirs(cache, exist_ok=True); rng = np.random.default_rng(5)
MANY = '340963 264377 346685'.split(); SOME = '184416 340962 353185 139973 62375 333420'.split(); FEW = '353923 162395 274510 333418 393402'.split(); ONE = '343957'
ROW = {r['fname']: f for f in ('dev', 'eval') for r in csv.DictReader(open(f'{meta}/{f}.csv'))}
def info(f): return json.load(open(next(p for p in (f'{meta}/{f}.json', f'{meta}/{f}i.json', f'{meta}/{f[:2]}i.json') if os.path.exists(p))))
INFO = {**info('dev'), **info('eval')}
def get(k):
    p = f'{cache}/{k}.wav'; assert 'publicdomain/zero' in INFO[k]['license'], k
    if not os.path.exists(p): subprocess.run(['curl', '-sfL', '--retry', '4', '-o', p, f'https://huggingface.co/datasets/Fhrozen/FSD50k/resolve/main/clips/{ROW[k]}/{k}.wav'], check=True)
    x = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32).astype(float); return k, x
with ThreadPoolExecutor(8) as ex: W = dict(ex.map(get, MANY+SOME+FEW+[ONE]))
def loud(x, win=.4): w = int(win*SR); c = np.cumsum(np.concatenate([[0], x*x])); return np.sqrt(np.maximum(c[w:]-c[:-w], 0)/w)
def part(k, secs):
    """The liveliest stretch of it, all at one level."""
    x = W[k]; n = min(int(secs*SR), len(x)); e = loud(x, n/SR) if n < len(x) else np.zeros(1); a = int(np.argmax(e)); s = x[a:a+n].copy(); f = min(n//4, int(.35*SR)); s[:f] *= np.linspace(0, 1, f); s[-f:] *= np.linspace(1, 0, f)**.7; return s/(np.sqrt((s*s).mean())+1e-9)
def lay(out, k, at, secs, gain, pan=0., end=None):
    s = part(k, secs); a = int(at*SR); s = s[:max(0, len(out)-a)]; s = s.copy()
    if end: q = int(.9*SR); m = min(len(s), int((end-at)*SR)); s = s[:m]; q = min(q, m//2); s[-q:] *= np.cos(np.linspace(0, np.pi/2, q))
    t = (pan+1)*np.pi/4; out[a:a+len(s), 0] += s*gain*np.cos(t); out[a:a+len(s), 1] += s*gain*np.sin(t)
def away(x, hi):
    """Six hundred metres of evening air: the top is gone, and the hills give some of it back late."""
    n = len(x)+3*SR; X = np.fft.rfft(x, n, axis=0); f = np.fft.rfftfreq(n, 1/SR)[:, None]; X = X/np.sqrt(1+(170/np.maximum(f, 1))**4)/np.sqrt(1+(f/hi)**4); dry = np.fft.irfft(X, n, axis=0)
    m = int(2.6*SR); t = np.arange(m)/SR; ir = rng.standard_normal((m, 2))*np.exp(-t/.62)[:, None]*np.clip(t/.05, 0, 1)[:, None]; ir /= np.sqrt((ir**2).sum(0)); wet = np.stack([np.fft.irfft(np.fft.rfft(dry[:, c], n+m)*np.fft.rfft(ir[:, c], n+m))[:n] for c in (0, 1)], 1); return dry*.75+wet*.5
def save(name, x, level):
    x = x*10**(level/20)/np.sqrt((x**2).mean()); x = np.tanh(x*1.05)/1.05; subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', '72k', f'src/duel/music/{name}.mp3'], input=x.astype(np.float32).tobytes(), check=True)
    print(name, f'{len(x)/SR:.2f}s peak {np.abs(x).max():.2f}', [round(float(20*np.log10(np.sqrt((x[i:i+SR]**2).mean())+1e-5))) for i in range(0, len(x)-SR//2, SR)])
# Round and round: whatever rings on past the end is laid over the beginning. `Tapes` cuts in a tenth of a second late.
ROUND = 12.0; L = np.zeros((int((ROUND+9)*SR), 2))
for i, k in enumerate(MANY): lay(L, k, i*3.6, 9, .5, (-.4, .3, 0)[i])
for i, k in enumerate(SOME): lay(L, k, (i*2.03) % 11, 5, .42, (-.8, .7, -.3, .5, -.6, .1)[i])
for i, k in enumerate(FEW): lay(L, k, .7+i*2.35, 3, .4, (.6, -.7, .2, -.4, .8)[i])
L = away(L, 3000); n = int(ROUND*SR); loop = L[:n].copy()
for a in range(n, len(L), n): s = L[a:a+n]; loop[:len(s)] += s
save('cheer', np.concatenate([loop, loop[:int(.6*SR)]]), -19)
# And then, one after another, they stop. The big crowds go first, then the groups, and the last is one person who has not looked up yet.
H = np.zeros((int(14.5*SR), 2))
for k, g, p, e in (('340963', .5, -.4, 3.0), ('264377', .5, .3, 4.2), ('346685', .42, 0, 2.2)): lay(H, k, 0, 6, g, p, e)
for k, a, g, p, e in (('184416', 0, .42, -.8, 5.0), ('139973', 0, .4, .5, 5.8), ('340962', 1.2, .4, .7, 6.6), ('353185', 2.4, .36, -.3, 7.0), ('62375', 3.0, .32, -.6, 7.6)): lay(H, k, a, 6, g, p, e)
for k, a, g, p in (('393402', 5.2, .34, .6), ('353923', 7.4, .32, -.5), ('274510', 8.4, .26, .2)): lay(H, k, a, 2.2, g, p)
lay(H, ONE, 11.2, 1.6, .24, -.2); save('hush', away(H, 3000), -23)
c = open('SOUND-CREDITS.md').read(); rows = ''.join(f"| [{INFO[k]['title']}](https://freesound.org/s/{k}/) | {INFO[k]['uploader']} | CC0 | the town cheering, far below |\n" for k in sorted(W, key=int) if f'/s/{k}/' not in c)
if rows: i = c.index('\n# Texture credits'); c = c[:i].rstrip('\n')+'\n'+rows+c[i:]; open('SOUND-CREDITS.md', 'w').write(c)
