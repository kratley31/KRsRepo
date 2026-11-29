// A longer check, not part of run_all: whole two-player games played through the page by pressing Hint and
// making the hinted move for both sides. That takes games through both collapses and every kind of ending.
// After every turn the pieces drawn on screen are compared with the engine's own replay of the same moves.
// Usage: node soak_test.js [games]
const { chromium } = require('playwright');
const { PAGE_URL, loadEngine } = require('./load.js');
const E = loadEngine()();
(async () => {
  const games = +process.argv[2] || 3;
  const browser = await chromium.launch();
  const pg = await browser.newPage({ viewport: { width: 1100, height: 800 } });
  const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await pg.goto(PAGE_URL); await pg.waitForTimeout(300);
  await pg.selectOption('#mode', 'pvp');
  let mismatches = 0; const endings = {};
  for (let g = 0; g < games; g++) {
    await pg.click('#newBtn'); if ((await pg.textContent('#newBtn')) !== 'New game') await pg.click('#newBtn');
    let P = E.initial(), turns = 0; const played = [];
    while (P.winner === E.NONE && turns < 400) {
      await pg.click('#hintBtn');
      await pg.waitForSelector('.tile.hint-to', { timeout: 15000 });
      const from = +(await pg.getAttribute('.tile.hint-from', 'data-sq')), to = +(await pg.getAttribute('.tile.hint-to', 'data-sq'));
      const m = E.legalMoves(P).find(x => x.from === from && x.to === to);
      if (!m) { mismatches++; console.log('hint is not a legal move for the test engine', from, to); break; }
      await pg.locator(`.tile[data-sq="${from}"]`).click({ force: true });
      await pg.locator(`.tile[data-sq="${to}"]`).click({ force: true });
      if (await pg.locator('.mark.armed').count()) await pg.locator(`.tile[data-sq="${to}"]`).click({ force: true });
      played.push(m.m); P = E.play(P, m.m); turns++;
      await pg.waitForTimeout(40);
      // what the page shows, against what the engine says
      const shown = (await pg.$$eval('.piece:not(.falling):not(.crumbling)', els => els.map(e => (+e.style.getPropertyValue('--r')) * 7 + (+e.style.getPropertyValue('--c')) + (e.classList.contains('moon') ? 'm' : 's')).sort().join(',')));
      const want = []; for (let sq = 0; sq < 49; sq++) if (P.b[sq]) want.push(sq + (E.SIDE_OF[P.b[sq]] ? 'm' : 's'));
      if (shown !== want.sort().join(',')) {
        mismatches++;
        console.log(`game ${g + 1} turn ${turns}: screen and engine differ after ${from}->${to}${m.shove ? ' (shove)' : ''}`);
        console.log('  page log tail:', (await pg.locator('#log li').allTextContents()).slice(-2).join(' | '), '| turns on page:', await pg.locator('#log li').count());
        console.log('  screen:', shown); console.log('  engine:', want.join(','));
        console.log('  moves so far:', JSON.stringify(played));
        break;
      }
      const gone = await pg.locator('.tile.gone').count(), expectGone = [0, 24, 40][P.shrink];
      if (gone !== expectGone) { mismatches++; console.log(`game ${g + 1} turn ${turns}: ${gone} squares gone, expected ${expectGone}`); }
    }
    const over = await pg.locator('#statusCard.over').count();
    if ((P.winner !== E.NONE) !== (over === 1)) { mismatches++; console.log(`game ${g + 1}: page and engine disagree about the game being over`); }
    const how = `${await pg.textContent('#status')} / ${await pg.textContent('#sub')} / board ${['7x7', '5x5', '3x3'][P.shrink]}`;
    endings[how] = (endings[how] || 0) + 1;
    console.log(`game ${g + 1}: ${turns} turns, ${how}`);
  }
  console.log(`soak: ${games} games, ${mismatches} mismatches, ${errs.length} page errors`, errs.slice(0, 3));
  await browser.close();
  process.exit(mismatches || errs.length ? 1 : 0);
})();
