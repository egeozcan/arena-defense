/**
 * Bakes the pictures of the dialogs from the game's own models, into public/art.
 *
 *   npm run dev -- --port 5233          (in another terminal)
 *   node tools/dialog-art/bake.cjs [--port 5233] [--work <folder>] [clips] [props] [boards] [foreman]
 *   node tools/dialog-art/bake.cjs reach          one picture or clip by name
 *   node tools/dialog-art/bake.cjs --repack clips
 *
 * Needs Playwright with Chromium and ffmpeg on this machine; the project does not depend on them.
 * Every clip follows a script tick by tick, so the same code gives the same pictures.
 */
const { execFileSync } = require('node:child_process');
const { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const { chromium } = require('playwright');

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const at = args.indexOf(`--${name}`);
  return at < 0 ? fallback : args.splice(at, 2)[1];
};
/** Only packs the pictures of the last recording again, for example after a change of quality. */
const REPACK = args.includes('--repack') && args.splice(args.indexOf('--repack'), 1);
const PORT = option('port', '5233');
const WORK = option('work', join(tmpdir(), 'dialog-art'));
const OUT = join(__dirname, '../../public/art');
const FPS = 30;
/** Length of the cross-fade that hides where a clip starts over, in seconds. */
const FADE = 0.3;

// A pair plays side by side in one file, so that failure and success never drift apart. Most of a
// calm picture stands still; the others need stronger compression for the same size.
const CLIPS = {
  reach: { parts: ['reach-a', 'reach-b'], size: [568, 400], calm: true },
  armor: { parts: ['armor-a', 'armor-b'], size: [568, 400], calm: true },
  rush: { parts: ['rush'], size: [1136, 400] },
  drive: { parts: ['drive'], size: [1136, 400] },
};
const PROPS = {
  clock: [420, 420],
  toolbox: [560, 460],
  blueprint: [560, 420],
  keys: [400, 520],
  clipboard: [420, 520],
  lantern: [400, 540],
};
const BOARDS = { plate: [480, 480], barn: [960, 150], yard: [960, 150] };
const FOREMAN = ['point', 'cheer', 'worry'];

const ffmpeg = (...rest) => execFileSync('ffmpeg', ['-y', '-v', 'error', ...rest.map(String)]);
const kb = (file) => `${(statSync(file).size / 1024).toFixed(0)} KB`;

async function open(browser, query, [width, height], scale) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale });
  page.setDefaultTimeout(600000);
  page.on('pageerror', (error) => console.error(query, error.message));
  await page.goto(`http://127.0.0.1:${PORT}/tools/dialog-art/index.html?${query}&dpr=${scale}`);
  await page.waitForFunction(() => window.art);
  return page;
}

/** A picture of a broken page must not end up in the game. */
async function sound(page, name) {
  const broken = await page.evaluate(
    () => !window.art || !!document.querySelector('vite-error-overlay'),
  );
  if (broken)
    throw new Error(`${name}: the page broke or reloaded. Do not edit files while it bakes.`);
}

async function clip(browser, name) {
  const { parts, size } = CLIPS[name];
  const taken = [];
  for (const part of parts) {
    const folder = join(WORK, part),
      note = join(WORK, `${part}.json`);
    if (REPACK) {
      taken.push(JSON.parse(readFileSync(note, 'utf8')));
      continue;
    }
    rmSync(folder, { recursive: true, force: true });
    mkdirSync(folder, { recursive: true });
    const page = await open(browser, `clip=${part}`, size, 2);
    const { length, still } = await page.evaluate(() => ({ ...window.art, show: undefined }));
    const frames = Math.round((length + FADE) * FPS);
    for (let i = 0; i < frames; i++) {
      await page.evaluate((t) => window.art.show(t), i / FPS);
      await page.screenshot({ path: join(folder, `${String(i).padStart(4, '0')}.png`) });
    }
    await sound(page, part);
    await page.close();
    const record = { folder, length, still: Math.round(still * FPS) };
    writeFileSync(note, JSON.stringify(record));
    taken.push(record);
    console.log(part, frames, 'frames');
  }
  encode(name, taken);
}

function encode(name, taken) {
  const { size, calm } = CLIPS[name];
  const folder = join(OUT, 'howto');
  mkdirSync(folder, { recursive: true });
  const shrink = `scale=${size[0]}:${size[1]}:flags=lanczos`;
  const side = taken.length > 1 ? `hstack=inputs=${taken.length}` : 'null';
  const inputs = taken.flatMap((t) => ['-framerate', FPS, '-i', join(t.folder, '%04d.png')]);
  // The end of a clip fades into the beginning that the player has just seen.
  const looped = taken
    .map(
      ({ length }, i) =>
        `[${i}]${shrink},split[a${i}][b${i}];[a${i}]trim=start=${FADE},setpts=PTS-STARTPTS[c${i}];` +
        `[b${i}]trim=end=${FADE},setpts=PTS-STARTPTS[d${i}];` +
        `[c${i}][d${i}]xfade=duration=${FADE}:offset=${length - FADE}[e${i}]`,
    )
    .join(';');
  const film = `${looped};${taken.map((_, i) => `[e${i}]`).join('')}${side},format=yuv420p[v]`;
  const file = join(folder, name);
  const video = [...inputs, '-filter_complex', film, '-map', '[v]', '-an'];
  const vp9 = [
    '-c:v',
    'libvpx-vp9',
    '-b:v',
    '0',
    '-crf',
    calm ? 46 : 53,
    '-row-mt',
    '1',
    '-g',
    '300',
  ];
  const log = join(WORK, name);
  ffmpeg(...video, ...vp9, '-pass', 1, '-passlogfile', log, '-f', 'null', '-');
  ffmpeg(...video, ...vp9, '-pass', 2, '-passlogfile', log, '-speed', 1, `${file}.webm`);
  const h264 = [
    '-c:v',
    'libx264',
    '-preset',
    'veryslow',
    '-crf',
    calm ? 29 : 32,
    '-movflags',
    '+faststart',
  ];
  ffmpeg(...video, ...h264, `${file}.mp4`);
  // The still has the best moment of each half, which the clip never shows at once.
  const stills = taken.flatMap((t) => [
    '-i',
    join(t.folder, `${String(t.still).padStart(4, '0')}.png`),
  ]);
  const poster = `${taken.map((_, i) => `[${i}]${shrink}[p${i}]`).join(';')};${taken.map((_, i) => `[p${i}]`).join('')}${side}`;
  ffmpeg(...stills, '-filter_complex', poster, '-c:v', 'libwebp', '-quality', 82, `${file}.webp`);
  console.log(name, kb(`${file}.webm`), kb(`${file}.mp4`), kb(`${file}.webp`));
}

async function picture(browser, kind, name, size, quality) {
  const folder = join(OUT, kind);
  mkdirSync(folder, { recursive: true });
  mkdirSync(WORK, { recursive: true });
  const page = await open(browser, `${kind}=${name}`, size, 2);
  const raw = join(WORK, `${kind}-${name}.png`);
  await page.screenshot({ path: raw, omitBackground: true });
  await sound(page, name);
  await page.close();
  const file = join(folder, `${name}.webp`);
  const shrink = `scale=${size[0]}:${size[1]}:flags=lanczos`;
  ffmpeg('-i', raw, '-vf', shrink, '-c:v', 'libwebp', '-quality', quality, file);
  console.log(kind, name, kb(file));
}

async function main() {
  const wanted = (group, name) => !args.length || args.includes(group) || args.includes(name);
  const browser = await chromium.launch({
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  for (const [name, size] of Object.entries(PROPS))
    if (wanted('props', name)) await picture(browser, 'prop', name, size, 84);
  for (const [name, size] of Object.entries(BOARDS))
    if (wanted('boards', name)) await picture(browser, 'board', name, size, 86);
  for (const name of FOREMAN)
    if (wanted('foreman', name)) await picture(browser, 'foreman', name, [560, 600], 86);
  for (const name of Object.keys(CLIPS)) if (wanted('clips', name)) await clip(browser, name);
  await browser.close();
}
main().catch((error) => {
  console.error(error);
  process.exit(1);
});
