// See a page of the app as a player does: a screenshot, the text on screen, and what went wrong (console errors,
// failed requests). Chromium is the machine's, driven by playwright-core.
//
//   node scripts/shot.mjs /dev/home                              signed out
//   node scripts/shot.mjs /dev/home --as demo                    the sample player, in the browser (no backend)
//   node scripts/shot.mjs /dev/home --as dev --seed fixture      a signed-in account born from PMG's games
//   node scripts/shot.mjs /dev/tree --as dev --width 1280        the same account, later
//
//   --base URL         the app (default http://localhost:5174, scripts/local-stack.sh)
//   --width N          390 by default (the phone); 1280 for the PC
//   --height N         844 by default
//   --out FILE         the screenshot (default: a new file in the system's temporary directory, its path printed)
//   --full             the whole page, not just the screen
//   --wait MS          extra time before looking (an engine evaluation, an animation)
//   --as dev           needs the backend's dev sign-in; --user NAME picks another account (default dev)
//   --seed fixture     starts the account over from PMG's games (implies --as dev): 5,654 of them cut at 80 plies,
//                      the 75 latest serious ones whole, with their clocks and their engine analyses
//   --seed FILE.json   starts it over from yours: [{ "color": "white", "moves": "e4 e5", "score": 1,
//                      "playedAt": "2026-11-01" }, …]; a serious game adds "initial": 900, "increment": 10,
//                      "speed": "rapid", "termination": "resignation", "clocks": [centiseconds left, one per ply]
//   --imported-on DAY  the day the repertoire is born (default 2025-12-31, as in the demo): games played after are
//                      checked against it
//
// For anything a screenshot cannot show (a click, a drag, a line built move by move), import `openApp` from this
// file in a script of your own: it returns the playwright page, signed in the same way.
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const beside = (path) => fileURLToPath(new URL(path, import.meta.url));
const FIXTURE = beside('../src/features/openings/fixtures/played-games.json');
export const SERIOUS_ANALYSES = beside('./seeds/serious-analyses.json');
const CHROMIUMS = ['/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome-stable', '/usr/bin/google-chrome'];

const fixtureGame = (game, rank) => ({
  id: `fixture${rank + 1}`,
  color: game.side === 'w' ? 'white' : 'black',
  moves: game.moves.join(' '),
  score: game.score,
  rating: game.rating,
  playedAt: game.playedAt,
});

// The fixture keeps the first 80 plies of each game, enough for the opening tree. Its 75 latest serious games (10
// minutes or more) are also in seeds/serious-games.json, whole and with their clocks: each takes the place of its
// short self, so the screens that read serious games (decisive errors, Convert, the roadmap's curve) have something
// to show. Their engine analyses come with them (seeds/serious-analyses.json, written by seed-analyses.mjs): the
// browser would take half an hour to redo them.
export const seriousGames = () => JSON.parse(readFileSync(beside('./seeds/serious-games.json'), 'utf8'));

/** The name of the app's engine setting: the app redoes an analysis kept under another one. */
export function analysisEngine() {
  const name = /name: ['"]([^'"]+)['"]/.exec(readFileSync(beside('../src/features/openings/analysis/engineSetting.ts'), 'utf8'));
  if (!name) throw new Error('analysis/engineSetting.ts: no engine name found (ANALYSIS_ENGINE = { name: … })');
  return name[1];
}

/** The seeded analyses the app will read: of a game of the seed, whole, under its engine setting. */
function seededAnalyses() {
  const engine = analysisEngine();
  const plies = new Map(seriousGames().map((game) => [game.id, game.moves.split(' ').length]));
  const analyses = JSON.parse(readFileSync(SERIOUS_ANALYSES, 'utf8')).filter((analysis) => (
    analysis.engine === engine && plies.get(analysis.id) === analysis.positions.length - 1
  ));
  const missing = plies.size - analyses.length;
  // The app does the missing ones itself, half a minute each: what reads them fills up as the pages are opened.
  const stale = missing ? `${missing} seeded serious games have no analysis under ${engine}: run \`node scripts/seed-analyses.mjs\`` : '';
  return { analyses, stale };
}

function fixtureWithSeriousGames() {
  const games = JSON.parse(readFileSync(FIXTURE, 'utf8')).map(fixtureGame);
  const opening = (game) => `${game.color} ${game.moves.split(' ').slice(0, 80).join(' ')}`;
  const rankOf = new Map(games.map((game, rank) => [opening(game), rank]));
  for (const serious of seriousGames()) {
    const rank = rankOf.get(opening(serious));
    if (rank === undefined) throw new Error(`seeds/serious-games.json: game ${serious.id} is not in the fixture`);
    games[rank] = serious;
  }
  return games;
}

function seededGames(seed) {
  return seed === 'fixture' ? fixtureWithSeriousGames() : JSON.parse(readFileSync(resolve(seed), 'utf8'));
}

/** Opens the app at `path` and returns `{ browser, page, problems }`; the caller closes the browser. */
export async function openApp(path, { base = 'http://localhost:5174', width = 390, height = 844, as, user = 'dev', seed, importedOn = '2025-12-31' } = {}) {
  as ??= seed ? 'dev' : 'out';
  if (seed && as !== 'dev') throw new Error('--seed gives games to a dev account: it goes with --as dev');
  const executablePath = process.env.CHROMIUM_PATH ?? CHROMIUMS.find((candidate) => existsSync(candidate));
  if (!executablePath) throw new Error('No Chromium found: set CHROMIUM_PATH');
  const browser = await chromium.launch({ executablePath });
  // Nothing is left running when the sign-in or the page fails.
  return signedIn(browser, path, { base, width, height, as, user, seed, importedOn }).catch(async (error) => {
    await browser.close();
    throw error;
  });
}

async function signedIn(browser, path, { base, width, height, as, user, seed, importedOn }) {
  const phone = width < 600;
  const context = await browser.newContext({ viewport: { width, height }, isMobile: phone, hasTouch: phone });

  const problems = [];
  if (as === 'demo') await context.addInitScript(() => localStorage.setItem('kumquat.v2.imported', '1'));
  if (as === 'dev') {
    const body = seed ? { username: user, reset: true, importedOn, games: seededGames(seed) } : { username: user };
    const response = await context.request.post(`${base}/api/auth/dev-login`, { data: body, timeout: 120_000 }).catch((error) => {
      throw new Error(`Nothing answers at ${base} (${error.message.split('\n')[0]}): start the app with \`make local\``);
    });
    if (!response.ok()) throw new Error(`dev sign-in refused (${response.status()}): ${await response.text()}`);
    if (seed === 'fixture') {
      const headers = { Authorization: `Bearer ${(await response.json()).token}` };
      const { analyses, stale } = seededAnalyses();
      if (stale) problems.push(stale);
      for (const { id, engine, positions } of analyses) {
        const kept = await context.request.put(`${base}/api/v2/analyses/lichess/${id}`, { headers, data: { engine, positions } });
        if (!kept.ok()) throw new Error(`analysis of ${id} refused (${kept.status()}): ${await kept.text()}`);
      }
    }
  }

  const page = await context.newPage();
  // Failed requests are listed by the response handler, with their address.
  page.on('console', (message) => message.type() === 'error' && !message.text().startsWith('Failed to load resource') && problems.push(`console: ${message.text()}`));
  page.on('pageerror', (error) => problems.push(`exception: ${error.message}`));
  // A request that got no answer at all (backend down, blocked); a navigation aborts its own pending ones.
  page.on('requestfailed', (request) => {
    const reason = request.failure()?.errorText ?? 'failed';
    if (!reason.includes('ERR_ABORTED')) problems.push(`${reason} ${request.method()} ${request.url()}`);
  });
  page.on('response', (response) => {
    // A visitor who is not signed in has no refresh cookie: that 401 is the app finding out, not a problem. For a
    // dev account it means the sign-in did not take.
    const expected = as !== 'dev' && response.status() === 401 && response.url().endsWith('/api/auth/refresh');
    if (response.status() >= 400 && !expected) problems.push(`${response.status()} ${response.request().method()} ${response.url()}`);
  });
  await page.goto(base + path, { waitUntil: 'load' }).catch((error) => {
    throw new Error(`Nothing answers at ${base} (${error.message.split('\n')[0]}): start the app with \`make local\``);
  });
  // The explorer and the engine can keep the network busy for long: past 15 s, look at what is there.
  await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => undefined);
  return { browser, page, problems };
}

function options(argv) {
  const parsed = { _: [] };
  for (let i = 0; i < argv.length; i += 1) {
    if (!argv[i].startsWith('--')) parsed._.push(argv[i]);
    else if (argv[i] === '--full') parsed.full = true;
    else parsed[argv[i].slice(2)] = argv[(i += 1)];
  }
  return parsed;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = options(process.argv.slice(2));
  if (!args._[0]) {
    console.error(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\nimport ')[0]);
    process.exit(1);
  }
  const { browser, page, problems } = await openApp(args._[0], {
    base: args.base,
    width: args.width && Number(args.width),
    height: args.height && Number(args.height),
    as: args.as,
    user: args.user,
    seed: args.seed,
    importedOn: args['imported-on'],
  }).catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
  if (args.wait) await page.waitForTimeout(Number(args.wait));
  // A file of its own: two agents on two worktrees do not read each other's page.
  const out = resolve(args.out ?? join(mkdtempSync(join(tmpdir(), 'kumquat-shot-')), 'shot.png'));
  await page.screenshot({ path: out, fullPage: Boolean(args.full) });
  console.log(`${page.url()}\nscreenshot: ${out}\n\n${await page.locator('body').innerText()}`);
  if (problems.length) console.log(`\nproblems:\n${[...new Set(problems)].join('\n')}`);
  await browser.close();
}
