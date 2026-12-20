// Writes seeds/serious-analyses.json: the engine analyses of the serious games of seeds/serious-games.json, as the
// app makes and keeps them. Run it again when the engine setting changes (ANALYSIS_ENGINE) or the games do, with the
// app running (`make local`): it does the analyses that are missing or out of date, about half a minute a game.
//
//   node scripts/seed-analyses.mjs [--base URL]
//
// The games themselves are the answer of GET /api/v2/games/full (the 75 latest of 10 minutes or more, `source`
// removed) after a real Chess.com import of PMG's account in the local stack. The fixture
// (generate-played-games-fixture.mjs) must hold the same games: `--seed fixture` refuses one it does not find.
import { writeFileSync } from 'node:fs';
import { analysisEngine, openApp, SERIOUS_ANALYSES, seriousGames } from './shot.mjs';

const games = seriousGames();
// An analysis counts once made with the app's engine setting.
const engine = analysisEngine();
const base = process.argv[2] === '--base' && process.argv[3] ? process.argv[3] : 'http://localhost:5174';
if (process.argv.length > 2 && base !== process.argv[3]) {
  console.error('cannot read the arguments: node scripts/seed-analyses.mjs [--base URL]');
  process.exit(1);
}
const { browser, page } = await openApp('/dev/home', { base, seed: 'fixture', user: 'seed-analyses' });
// The page analyses and keeps the games one by one; what the server holds is read with a session of the same account.
const kept = async () => {
  const session = await page.context().request.post(`${base}/api/auth/dev-login`, { data: { username: 'seed-analyses' } });
  const keys = games.map((game) => `lichess:${game.id}`).join(',');
  const answer = await page.context().request.get(`${base}/api/v2/analyses`, {
    params: { keys },
    headers: { Authorization: `Bearer ${(await session.json()).token}` },
  });
  return (await answer.json()).analyses.filter((analysis) => analysis.engine === engine);
};
let analyses = await kept();
// Five minutes without a new analysis: the engine does not start, or the page is gone.
for (let stalled = 0; analyses.length < games.length && stalled < 5 * 60; stalled += 15) {
  await page.waitForTimeout(15_000);
  const now = await kept();
  if (now.length !== analyses.length) {
    console.log(`${now.length}/${games.length}`);
    stalled = 0;
  }
  analyses = now;
}
await browser.close();
// What is done is kept even when the run stops short: the next one starts from there.
const of = new Map(analyses.map(({ id, positions }) => [id, { id, engine, positions }]));
const lines = games.filter((game) => of.has(game.id)).map((game) => JSON.stringify(of.get(game.id)));
writeFileSync(SERIOUS_ANALYSES, `[\n${lines.join(',\n')}\n]\n`);
console.log(`wrote ${SERIOUS_ANALYSES}`);
if (analyses.length < games.length) {
  console.error(`only ${analyses.length} of ${games.length} games were analysed: run it again`);
  process.exit(1);
}
