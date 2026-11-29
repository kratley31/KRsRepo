// Builds og-image.png, the preview shown when a link to the game is shared. It comes out at twice the size:
// shrink it to 1200x630 afterwards (the notes say how).
const { chromium } = require('playwright');
const { PAGE_URL, rng, loadEngine } = require('./load.js');
const E = loadEngine()();
(async () => {
  // a lively position: fifteen turns into a computer game, two players so nothing is "thinking"
  const rand = rng(12); let P = E.initial(); const moves = [];
  while (moves.length < 15) { const r = E.think(P, { depth: 3, margin: 30, random: rand }); moves.push(r.move); P = E.play(P, r.move); }
  const saved = JSON.stringify({ mode: 'pvp', level: 'normal', sound: false, danger: false, moves, seen: true });
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1000, height: 900 }, deviceScaleFactor: 2 });
  await ctx.addInitScript(`try { localStorage.setItem('brink.v2', ${JSON.stringify(saved)}); } catch (e) {}`);
  const pg = await ctx.newPage(); await pg.goto(PAGE_URL); await pg.waitForTimeout(500);
  // show a piece's moves, preferring one with a shove
  const mine = E.legalMoves(P), pick = mine.find(m => m.shove && m.fallSq < 0 && E.TYPE_OF[P.b[m.from]] === E.RAM) || mine.find(m => m.shove) || mine[0];
  await pg.locator(`.tile[data-sq="${pick.from}"]`).click({ force: true }); await pg.waitForTimeout(300);
  const board = (await pg.locator('#abyss').screenshot()).toString('base64');
  const card = await ctx.newPage();
  await card.setViewportSize({ width: 1200, height: 630 });
  await card.setContent(`<!doctype html><meta charset="utf-8"><style>
    body{margin:0;width:1200px;height:630px;background:#f3eee5;color:#2a2521;font-family:ui-sans-serif,system-ui,"Segoe UI",Roboto,"DejaVu Sans",sans-serif;display:flex;align-items:center;overflow:hidden}
    .t{padding:0 0 0 76px;width:520px;box-sizing:border-box}
    h1{font-size:112px;letter-spacing:.06em;margin:0;font-weight:800;line-height:1} h1 span{color:#a95f0c}
    p{font-size:35px;line-height:1.3;margin:26px 0 0;color:#665c53}
    .u{font-size:24px;margin-top:38px;color:#a95f0c;font-weight:700}
    img{width:574px;height:574px;margin-left:78px;border-radius:26px;box-shadow:0 18px 50px rgba(0,0,0,.28)}
  </style><div class="t"><h1>BRIN<span>K</span></h1><p>No captures. Shove pieces off a crumbling board.</p><div class="u">A strategy game for one or two</div></div><img src="data:image/png;base64,${board}">`);
  await card.waitForTimeout(300);
  await card.screenshot({ path: require('path').resolve(__dirname, '..', 'og-image.png') });
  await b.close();
})();
