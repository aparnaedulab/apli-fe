/**
 * Records the instructional video for a portal: signs in as a demo account,
 * walks the portal's Guide tour (components/guide/guideContent.ts - the same
 * steps the in-app tour shows), captions each step on screen, and writes an
 * MP4 to public/videos/<area>.mp4 plus public/videos/manifest.json, which the
 * Guide reads to offer "Watch the video".
 *
 *   PW=<the demo password> npm run videos -- --area platform --email admin@apli.example
 *
 * Areas: student, campus, company, admin, platform. Run it against the Vite
 * dev server (default http://localhost:5180) with demo data loaded - never
 * against real people's accounts, as their data would be in the video.
 *
 * Needs Google Chrome and ffmpeg. CHROME and FFMPEG override where they are.
 * Node 22+, or Node 20 with --experimental-websocket (the npm script adds it).
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith('--') ? [...acc, [a.slice(2), all[i + 1]]] : acc), []),
);
const AREA = args.area;
const EMAIL = args.email;
const BASE = args.base ?? 'http://localhost:5180';
const PW = process.env.PW;
const PORT = Number(args.port ?? 9720);
const OUT = resolve(dirname(fileURLToPath(import.meta.url)), '../public/videos');
const CHROME =
  process.env.CHROME ??
  ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync);
const FFMPEG = process.env.FFMPEG ?? 'ffmpeg';
const W = 1280;
const H = 720;

if (!['student', 'campus', 'company', 'admin', 'platform'].includes(AREA) || !EMAIL || !PW) {
  console.error('Usage: PW=<password> npm run videos -- --area <student|campus|company|admin|platform> --email <demo login>');
  process.exit(1);
}
if (!CHROME) throw new Error('Chrome not found: set CHROME.');

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/* --- the browser ---------------------------------------------------------- */

const profile = mkdtempSync(join(tmpdir(), 'apli-video-'));
const frames = mkdtempSync(join(tmpdir(), 'apli-frames-'));
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${PORT}`, '--no-first-run', '--disable-extensions', '--hide-scrollbars', `--window-size=${W},${H}`, `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });

let ws;
let seq = 0;
const pending = new Map();
const shots = []; // { file, t }
function send(method, params = {}) {
  return new Promise((res, rej) => {
    const id = ++seq;
    pending.set(id, (m) => (m.error ? rej(new Error(`${method}: ${m.error.message}`)) : res(m.result)));
    ws.send(JSON.stringify({ id, method, params }));
  });
}
async function ev(expression) {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? 'evaluate failed');
  return r.result.value;
}

async function connect() {
  for (let i = 0; i < 40; i++) {
    try {
      const list = await fetch(`http://127.0.0.1:${PORT}/json/list`).then((r) => r.json());
      const page = list.find((t) => t.type === 'page');
      if (page) {
        ws = new WebSocket(page.webSocketDebuggerUrl);
        await new Promise((r) => ws.addEventListener('open', r));
        ws.addEventListener('message', (e) => {
          const m = JSON.parse(e.data);
          if (m.id) {
            pending.get(m.id)?.(m);
            pending.delete(m.id);
          }
          if (m.method === 'Page.screencastFrame') {
            const file = join(frames, `f${String(shots.length).padStart(6, '0')}.jpg`);
            writeFileSync(file, Buffer.from(m.params.data, 'base64'));
            shots.push({ file, t: m.params.metadata.timestamp });
            send('Page.screencastFrameAck', { sessionId: m.params.sessionId }).catch(() => {});
          }
        });
        return;
      }
    } catch {
      /* not up yet */
    }
    await wait(250);
  }
  throw new Error('Could not reach Chrome.');
}

/* --- what is drawn over the page ------------------------------------------ */

const OVERLAY = `(() => {
  if (document.getElementById('rec-cap')) return;
  const s = document.createElement('style');
  s.textContent = \`
    #rec-cap { position: fixed; left: 24px; right: 24px; bottom: 22px; z-index: 2147483647; display: flex; gap: 18px; align-items: center;
      padding: 16px 22px; border-radius: 14px; background: rgba(13,27,62,.93); color: #fff; font: 500 17px/1.45 'Segoe UI', system-ui, sans-serif;
      box-shadow: 0 10px 30px rgba(0,0,0,.25); transition: opacity .35s; }
    #rec-cap b { display: block; font-size: 20px; margin-bottom: 2px; }
    #rec-cap .n { flex: none; width: 46px; height: 46px; border-radius: 50%; background: #2453ff; display: grid; place-items: center; font-weight: 700; font-size: 15px; }
    #rec-card { position: fixed; inset: 0; z-index: 2147483646; display: grid; place-items: center; background: linear-gradient(135deg,#0d1b3e,#2453ff);
      color: #fff; font: 600 20px/1.5 'Segoe UI', system-ui, sans-serif; text-align: center; transition: opacity .4s; }
    #rec-card h1 { font-size: 44px; margin: 0 0 12px; letter-spacing: -.02em; }
    #rec-card p { max-width: 820px; margin: 0 auto; font-weight: 400; opacity: .92; }
    #rec-card small { display: block; margin-top: 26px; font-size: 15px; opacity: .7; letter-spacing: .12em; text-transform: uppercase; }
    .rec-ring { outline: 3px solid #ffb020 !important; outline-offset: 3px; border-radius: 8px; transition: outline-color .3s; }
    .gd-fab, .gd-launch, [aria-label="Open the guide"] { visibility: hidden !important; }
  \`;
  document.head.appendChild(s);
})()`;

const caption = (n, total, title, text) => `(() => {
  ${OVERLAY};
  document.getElementById('rec-card')?.remove();
  let c = document.getElementById('rec-cap');
  if (!c) { c = document.createElement('div'); c.id = 'rec-cap'; document.body.appendChild(c); }
  c.innerHTML = '<span class="n">${n}/${total}</span><div><b class="t"></b><span class="x"></span></div>';
  c.querySelector('.t').textContent = ${JSON.stringify(title)};
  c.querySelector('.x').textContent = ${JSON.stringify(text)};
})()`;

const card = (title, text, kicker) => `(() => {
  ${OVERLAY};
  document.getElementById('rec-cap')?.remove();
  let c = document.getElementById('rec-card');
  if (!c) { c = document.createElement('div'); c.id = 'rec-card'; document.body.appendChild(c); }
  c.innerHTML = '<div><h1></h1><p></p><small></small></div>';
  c.querySelector('h1').textContent = ${JSON.stringify(title)};
  c.querySelector('p').textContent = ${JSON.stringify(text)};
  c.querySelector('small').textContent = ${JSON.stringify(kicker)};
})()`;

/** Points at the menu item for a page, briefly. */
const ring = (link) => `(() => {
  document.querySelectorAll('.rec-ring').forEach((e) => e.classList.remove('rec-ring'));
  const path = ${JSON.stringify(link ?? '')}.split('?')[0];
  const a = [...document.querySelectorAll('header a[href], nav a[href], aside a[href]')].find((a) => a.getAttribute('href') === path);
  if (a) { a.classList.add('rec-ring'); setTimeout(() => a.classList.remove('rec-ring'), 1800); }
})()`;

/** In-app navigation, as a click on the menu would do it. */
const go = (link) => `(() => { history.pushState({}, '', ${JSON.stringify(link)}); dispatchEvent(new PopStateEvent('popstate')); })()`;

/* --- the walk ------------------------------------------------------------- */

const readTime = (text) => Math.min(9000, Math.max(4200, 2200 + text.length * 55));

async function main() {
  await connect();
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });

  // Sign in through the form.
  await send('Page.navigate', { url: `${BASE}/login` });
  await wait(2500);
  const typed = await ev(`(() => {
    const set = (el, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); };
    const e = document.querySelector('input[type=email]'), p = document.querySelector('input[type=password]');
    if (!e || !p) return false;
    set(e, ${JSON.stringify(EMAIL)}); set(p, ${JSON.stringify(PW)});
    [...document.querySelectorAll('form button')].find((b) => /sign in/i.test(b.textContent))?.click();
    return true;
  })()`);
  if (!typed) throw new Error('No sign-in form at /login.');
  await wait(4000);
  const me = await ev(`fetch('/api/auth/me', { credentials: 'include' }).then((r) => r.ok ? r.json() : null)`);
  if (!me?.user) throw new Error('Sign-in failed: check the email and PW.');
  // The tours have done their job in the video; do not let one pop up over it
  // (a link can lead into a neighbouring portal, with its own tour).
  await ev(`['student', 'campus', 'company', 'admin', 'platform'].forEach((a) => localStorage.setItem('guide.tour.' + a + '.' + ${JSON.stringify(me.user.id)}, '1'))`);

  const guide = await ev(`import('/src/components/guide/guideContent.ts').then((m) => { const g = m.GUIDES[${JSON.stringify(AREA)}]; return { name: g.name, welcome: g.welcome, tour: g.tour }; })`);
  const steps = guide.tour;
  const first = steps.find((s) => s.link)?.link ?? '/';
  await send('Page.navigate', { url: BASE + first });
  await wait(3000);

  // The title card is up before the first frame, so the video opens on it.
  await ev(card(`${guide.name} portal`, guide.welcome, 'Apli.ai · how it works'));
  await wait(400);
  await send('Page.startScreencast', { format: 'jpeg', quality: 82, maxWidth: W, maxHeight: H, everyNthFrame: 1 });
  const started = Date.now();
  await wait(5200);

  for (const [i, s] of steps.entries()) {
    if (s.link) {
      await ev(go(s.link));
      await wait(900);
    }
    await ev(caption(i + 1, steps.length, s.title, s.text));
    await ev(ring(s.link));
    const hold = readTime(s.text);
    // A slow look down the page and back, so long pages are seen.
    await wait(hold * 0.45);
    await ev(`window.scrollTo({ top: Math.min(420, document.documentElement.scrollHeight - innerHeight), behavior: 'smooth' })`);
    await wait(hold * 0.3);
    await ev(`window.scrollTo({ top: 0, behavior: 'smooth' })`);
    await wait(hold * 0.25);
  }

  await ev(card('Stuck? Ask the Guide', 'The Guide button at the bottom right of every page answers "where is…" and "how do I…" questions and takes you there. Get help, in your account menu, reaches the Apli.ai team.', 'Apli.ai'));
  await wait(4500);
  await send('Page.stopScreencast');
  await wait(300);
  return { steps: steps.length, seconds: Math.round((Date.now() - started) / 1000), name: guide.name };
}

function encode(file) {
  if (shots.length < 2) throw new Error('No frames were captured.');
  const end = shots[shots.length - 1].t + 0.5;
  const lines = shots.flatMap((s, i) => [`file '${s.file.replace(/\\/g, '/')}'`, `duration ${((shots[i + 1]?.t ?? end) - s.t).toFixed(3)}`]);
  lines.push(`file '${shots[shots.length - 1].file.replace(/\\/g, '/')}'`);
  const list = join(frames, 'list.txt');
  writeFileSync(list, lines.join('\n'));
  const r = spawnSync(FFMPEG, ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-vf', `fps=25,scale=${W}:${H}:force_original_aspect_ratio=decrease,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:color=white,format=yuv420p`, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '27', '-movflags', '+faststart', file], { stdio: 'inherit' });
  if (r.status !== 0) throw new Error('ffmpeg failed.');
}

try {
  const run = await main();
  mkdirSync(OUT, { recursive: true });
  const file = join(OUT, `${AREA}.mp4`);
  encode(file);
  const manifestFile = join(OUT, 'manifest.json');
  const manifest = existsSync(manifestFile) ? JSON.parse(readFileSync(manifestFile, 'utf8')) : {};
  manifest[AREA] = { file: `/videos/${AREA}.mp4`, title: `${run.name} portal: how it works`, seconds: run.seconds, steps: run.steps, recordedAt: new Date().toISOString().slice(0, 10) };
  writeFileSync(manifestFile, JSON.stringify(manifest, null, 2) + '\n');
  console.log(`Wrote ${file} (${run.seconds} s, ${run.steps} steps, ${shots.length} frames).`);
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
} finally {
  ws?.close();
  chrome.kill();
  await wait(1200);
  for (const d of [profile, frames]) rmSync(d, { recursive: true, force: true });
}
