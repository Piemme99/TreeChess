// See the whole app in one go, as `make see` does: every page at the phone's width and the PC's, signed in on an
// account born from PMG's games (shot.mjs, `--seed fixture`), plus the Home of a visitor and of the sample player.
// Prints one line a page with what went wrong on it, and leaves in the output directory a screenshot and the text of
// each page, and two contact sheets (sheet-390.png, sheet-1280.png) to look at first. Exits 1 on a problem.
//
//   node scripts/see.mjs                       the app of `make local`
//   node scripts/see.mjs --only tree,review    some pages only (names below)
//   node scripts/see.mjs --out DIR --base URL
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { openApp } from './shot.mjs';

const PAGES = [
  { name: 'visitor', path: '/dev/home', as: 'out' },
  { name: 'demo', path: '/dev/home', as: 'demo' },
  { name: 'home', path: '/dev/home' },
  { name: 'tree', path: '/dev/tree' },
  { name: 'review', path: '/dev/review' },
  { name: 'practice', path: '/dev/practice?side=w' },
  { name: 'convert', path: '/dev/convert' },
  { name: 'roadmap', path: '/dev/roadmap' },
  { name: 'flame-graph', path: '/dev/flame-graph' },
];
const WIDTHS = [
  { width: 390, height: 844 },
  { width: 1280, height: 800 },
];
// An account of its own: walking the pages starts it over, and must not take the one an agent is working on.
const USER = 'see';
const AT_ONCE = 3;

const args = { only: '', out: '', base: 'http://localhost:5174' };
for (let i = 2; i < process.argv.length; i += 2) {
  const name = process.argv[i].replace(/^--/, '');
  if (!process.argv[i].startsWith('--') || !(name in args) || process.argv[i + 1] === undefined) {
    console.error(`cannot read "${process.argv[i]}": --only NAME,NAME  --out DIR  --base URL`);
    process.exit(1);
  }
  args[name] = process.argv[i + 1];
}
const only = args.only.split(',').filter(Boolean);
const unknown = only.filter((name) => !PAGES.some((page) => page.name === name));
if (unknown.length) {
  console.error(`unknown page: ${unknown.join(', ')} (${PAGES.map((page) => page.name).join(', ')})`);
  process.exit(1);
}
const out = args.out ? resolve(args.out) : mkdtempSync(join(tmpdir(), 'kumquat-see-'));
mkdirSync(out, { recursive: true });

// The opening explorer answers a Lichess token only, and a visitor what it already holds: its refusal is the app as
// it is for a visitor, and for the dev account a known gap said once, unless the account was given a token
// (DEV_LICHESS_TOKEN, which scripts/local-stack.sh reads in .env) and Lichess refuses it.
const noExplorer = (problem) => /^403 GET .*\/api\/explorer\//.test(problem);
const ENV = fileURLToPath(new URL('../../.env', import.meta.url));
const lichessToken = existsSync(ENV) && /^DEV_LICHESS_TOKEN=\S/m.test(readFileSync(ENV, 'utf8'));

async function see({ name, path, as = 'dev' }, { width, height }, seed) {
  const shot = `${name}-${width}.png`;
  const { browser, page, problems } = await openApp(path, { base: args.base, width, height, as, user: USER, seed });
  try {
    // An evaluation, a drawing that settles.
    await page.waitForTimeout(1500);
    const text = await page.locator('body').innerText();
    await page.screenshot({ path: join(out, shot) });
    writeFileSync(join(out, `${name}-${width}.txt`), `${text}\n`);
    const found = [...new Set(problems)];
    if (!text.trim()) found.push('the page is empty');
    const known = (problem) => noExplorer(problem) && !(as === 'dev' && lichessToken);
    return { name, width, shot, problems: found.filter((problem) => !known(problem)), explorer: as === 'dev' && found.some(known) };
  } finally {
    await browser.close();
  }
}

const jobs = PAGES.filter((page) => !only.length || only.includes(page.name)).flatMap((page) => WIDTHS.map((size) => ({ page, size })));
const results = new Array(jobs.length);
const failed = (error) => ({ problems: [error.message.split('\n')[0]] });
const run = async (rank, seed) => {
  const { page, size } = jobs[rank];
  results[rank] = { name: page.name, width: size.width, ...(await see(page, size, seed).catch(failed)) };
};
// The account is born once, before the pages that read it.
const first = jobs.findIndex((job) => (job.page.as ?? 'dev') === 'dev');
if (first >= 0) await run(first, 'fixture');
const waiting = jobs.map((_, rank) => rank).filter((rank) => rank !== first);
await Promise.all(Array.from({ length: AT_ONCE }, async () => {
  while (waiting.length) await run(waiting.shift());
}));

const sheets = [];
for (const { width } of WIDTHS) {
  const shots = results.filter((result) => result.width === width && result.shot);
  if (!shots.length) continue;
  const figures = shots.map(({ name, shot, problems }) => (
    `<figure><figcaption>${name}${problems.length ? ' — PROBLEM' : ''}</figcaption><img src="${pathToFileURL(join(out, shot))}" width="${width}"></figure>`
  ));
  const columns = width < 600 ? 5 : 2;
  const html = `<!doctype html><meta charset="utf-8"><style>
    body { margin: 0; padding: 16px; background: #222; font: 600 22px sans-serif; color: #fff;
      display: grid; grid-template-columns: repeat(${columns}, ${width}px); gap: 16px; width: max-content; }
    figure { margin: 0; } figcaption { padding: 4px 0 8px; } img { display: block; }
  </style>${figures.join('')}`;
  const sheet = join(out, `sheet-${width}.html`);
  writeFileSync(sheet, html);
  const { browser, page } = await openApp('', { base: pathToFileURL(sheet).href, width: 1280, height: 800 });
  await page.screenshot({ path: join(out, `sheet-${width}.png`), fullPage: true });
  await browser.close();
  sheets.push(join(out, `sheet-${width}.png`));
}

let bad = 0;
for (const { name, width, shot, problems } of results) {
  bad += problems.length ? 1 : 0;
  console.log(`${problems.length ? 'PROBLEM' : 'ok     '}  ${name.padEnd(12)} ${String(width).padStart(4)}  ${shot ? join(out, shot) : ''}`);
  for (const problem of problems) console.log(`           ${problem}`);
}
if (results.some((result) => result.explorer)) {
  console.log('\nnot seen: what reads the Lichess opening explorer (Gaps, the moves of your level in Practice, move statistics).');
  console.log('The dev account has no Lichess token: put DEV_LICHESS_TOKEN=lip_… in .env and start the app again.');
}
if (sheets.length) {
  console.log(`\ncontact sheets: ${sheets.join('  ')}`);
  console.log(`each page: its screenshot and its text (NAME-WIDTH.png, .txt) in ${out}`);
}
if (bad) {
  console.log(`\n${bad} of ${results.length} pages have a problem`);
  process.exit(1);
}
