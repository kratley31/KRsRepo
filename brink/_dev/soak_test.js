// A longer check, not part of run_all: whole games played through the page by pressing Hint and making the
// hinted move. That takes games through both collapses and every kind of ending. After every turn the pieces
// drawn on screen are compared with the engine's own replay of the same moves.
// Usage: node soak_test.js [games] [pvp|ai-sun|ai-moon] [desktop|phone]
//   pvp      both sides follow the hints
//   ai-sun   the hints play Sun against the computer on Hard; ai-moon the same as Moon, with the board turned
const { chromium, devices } = require('playwright');
const { PAGE_URL, loadEngine } = require('./load.js');
const E = loadEngine()();
(async () => {
  const games = +process.argv[2] || 3, mode = process.argv[3] || 'pvp', phone = process.argv[4] === 'phone';
  const browser = await chromium.launch();
  const ctx = await browser.newContext(phone ? { ...devices['iPhone 13'] } : { viewport: { width: 1100, height: 800 } });
  const pg = await ctx.newPage();
  const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await pg.goto(PAGE_URL); await pg.waitForTimeout(300);
  await pg.selectOption('#mode', mode);
  if (mode !== 'pvp') await pg.selectOption('#level', 'hard');
  const human = mode === 'ai-sun' ? 0 : mode === 'ai-moon' ? 1 : -1;
  const idle = () => pg.waitForFunction(() => document.getElementById('thinking').hidden, null, { timeout: 30000 });
  const sqOf = n => E.sqOf(n);
  let mismatches = 0;
  const bad = msg => { mismatches++; console.log(msg); };
  for (let g = 0; g < games; g++) {
    await pg.click('#newBtn'); if ((await pg.textContent('#newBtn')) !== 'New game') await pg.click('#newBtn');
    let P = E.initial(), ok = true;
    // Bring the test's own position up to date with whatever the computer has played, by reading the move log.
    const catchUp = async () => {
      await idle();
      const lines = await pg.locator('#log li').allTextContents();
      while (P.ply < lines.length && ok) {
        const mm = /([a-g][1-7])–([a-g][1-7])/.exec(lines[P.ply]);
        const m = mm && E.legalMoves(P).find(x => x.from === sqOf(mm[1]) && x.to === sqOf(mm[2]));
        if (!m) { bad(`game ${g + 1}: cannot follow the log line "${lines[P.ply]}"`); ok = false; break; }
        P = E.play(P, m.m);
      }
    };
    const compare = async where => {
      const shown = (await pg.$$eval('.piece:not(.falling):not(.crumbling)', els => els.map(e => e.style.getPropertyValue('--r') + ':' + e.style.getPropertyValue('--c') + (e.classList.contains('moon') ? 'm' : 's')).sort().join(',')));
      const flip = human === 1, want = [];
      for (let sq = 0; sq < 49; sq++) if (P.b[sq]) { const v = flip ? 48 - sq : sq; want.push(((v / 7) | 0) + ':' + (v % 7) + (E.SIDE_OF[P.b[sq]] ? 'm' : 's')); }
      if (shown !== want.sort().join(',')) { bad(`game ${g + 1} turn ${P.ply} (${where}): screen and engine differ`); ok = false; }
      const gone = await pg.locator('.tile.gone').count();
      if (gone !== [0, 24, 40][P.shrink]) { bad(`game ${g + 1} turn ${P.ply}: ${gone} squares gone, expected ${[0, 24, 40][P.shrink]}`); ok = false; }
    };
    await catchUp();
    while (ok && P.winner === E.NONE && P.ply < 400) {
      await pg.click('#hintBtn');
      await pg.waitForSelector('.tile.hint-to', { timeout: 20000 });
      const from = +(await pg.getAttribute('.tile.hint-from', 'data-sq')), to = +(await pg.getAttribute('.tile.hint-to', 'data-sq'));
      const m = E.legalMoves(P).find(x => x.from === from && x.to === to);
      if (!m) { bad(`game ${g + 1} turn ${P.ply}: the hint ${from}->${to} is not a legal move for the test engine`); break; }
      await pg.locator(`.tile[data-sq="${from}"]`).click({ force: true });
      await pg.locator(`.tile[data-sq="${to}"]`).click({ force: true });
      if (await pg.locator('.mark.armed').count()) await pg.locator(`.tile[data-sq="${to}"]`).click({ force: true });
      P = E.play(P, m.m);
      await pg.waitForTimeout(40);
      if (human < 0) await compare('after the move');
      await catchUp();                                          // the computer's reply, if it is playing
      if (ok && human >= 0) { await pg.waitForTimeout(350); await compare('after the reply'); }
    }
    const over = await pg.locator('#statusCard.over').count();
    if (ok && (P.winner !== E.NONE) !== (over === 1)) bad(`game ${g + 1}: page and engine disagree about the game being over`);
    console.log(`game ${g + 1}: ${P.ply} turns, ${await pg.textContent('#status')} / ${await pg.textContent('#sub')} / board ${['7x7', '5x5', '3x3'][P.shrink]}`);
  }
  console.log(`soak (${mode}, ${phone ? 'phone' : 'desktop'}): ${games} games, ${mismatches} mismatches, ${errs.length} page errors`, errs.slice(0, 3));
  await browser.close();
  process.exit(mismatches || errs.length ? 1 : 0);
})();
