// Drives the real page in a headless browser: plays whole games by clicking, and checks the interface features.
// Needs Playwright with Chromium (npm i playwright). Run: node ui_test.js
const { chromium, devices } = require('playwright');
const { PAGE_URL, rng, loadEngine } = require('./load.js');
const E = loadEngine()();

let pass = 0, fail = 0;
const ok = (cond, name) => { if (cond) pass++; else { fail++; console.log('FAIL:', name); } };
const errs = [];

async function open(browser, opts, init, tail) {
  const ctx = await browser.newContext(opts || { viewport: { width: 1100, height: 800 } });
  if (init) await ctx.addInitScript(init);
  const pg = await ctx.newPage();
  pg.on('pageerror', e => errs.push(e.message));
  pg.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await pg.goto(PAGE_URL + (tail || ''));
  await pg.waitForTimeout(300);
  return pg;
}
const idle = pg => pg.waitForFunction(() => document.getElementById('thinking').hidden, null, { timeout: 20000 });
const tile = (pg, sq) => pg.locator(`.tile[data-sq="${sq}"]`);
const turns = pg => pg.locator('#log li').count();
const gameOver = async pg => (await pg.locator('#statusCard.over').count()) > 0;
async function move(pg, from, to) { await tile(pg, from).click({ force: true }); await tile(pg, to).click({ force: true }); await pg.waitForTimeout(80); }

// Make one move for `side` the way a person would: click a piece, then one of the marked squares.
async function clickMove(pg, side, rand) {
  const pieces = await pg.$$eval(`.piece.${side}:not(.falling):not(.crumbling)`, els => els.map(e => [+e.style.getPropertyValue('--r'), +e.style.getPropertyValue('--c')]));
  for (let tries = 0; tries < 80; tries++) {
    const [r, c] = pieces[(rand() * pieces.length) | 0];
    await pg.locator('.tile').nth(r * 7 + c).click({ force: true });
    const marks = await pg.$$eval('.tile', ts => ts.map((t, i) => t.querySelector('.mark:not(.ghost)') ? i : -1).filter(i => i >= 0));
    if (marks.length) {
      const target = pg.locator('.tile').nth(marks[(rand() * marks.length) | 0]);
      await target.click({ force: true });
      if (await pg.locator('.mark.armed').count()) await target.click({ force: true });   // a losing move: press again to play it anyway
      return true;
    }
  }
  return false;
}
async function newGame(pg) {
  await pg.click('#newBtn');
  if ((await pg.textContent('#newBtn')) !== 'New game') await pg.click('#newBtn');
  await pg.waitForTimeout(150);
}

(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });

  /* ---- whole games, every mode ---- */
  let pg = await open(browser);
  ok(await pg.inputValue('#level') === 'auto' && /level 2 of 12/.test(await pg.textContent('#record')), 'a new player starts on Auto difficulty, level 2 of 12');
  for (const [mode, level, seed] of [['ai-sun', 'auto', 5], ['ai-moon', 'normal', 6], ['ai-sun', 'hard', 7], ['pvp', 'normal', 8]]) {
    const rand = rng(seed);
    await pg.selectOption('#mode', mode);
    if (mode !== 'pvp') await pg.selectOption('#level', level);
    await newGame(pg);
    let n = 0, stuck = false;
    for (; n < 400; n++) {
      await idle(pg);
      if (await gameOver(pg)) break;
      const st = await pg.textContent('#status');
      const side = mode === 'pvp' ? (st.startsWith('Sun') ? 'sun' : 'moon') : (mode === 'ai-sun' ? 'sun' : 'moon');
      if (!(await clickMove(pg, side, rand))) { stuck = true; break; }
      await pg.waitForTimeout(30);
    }
    ok(!stuck && await gameOver(pg), `${mode}/${level}: a whole game can be played to the end by clicking`);
    ok((await pg.textContent('#sub')).length > 5, `${mode}/${level}: the result is explained`);
    ok(await pg.locator('#againBtn').isVisible() && await pg.locator('#reviewBtn').isVisible(), `${mode}/${level}: Play again and Look back are offered`);
    if (level === 'auto') ok(/level 1 of 12.*0 won, 1 lost/.test(await pg.textContent('#record')), 'after a loss Auto steps down a level and counts the game');
    else if (mode !== 'pvp') ok(/Against \w+: \d+ won, \d+ lost/.test(await pg.textContent('#record')), `${mode}/${level}: the result is added to the record`);
  }
  // take back after the end, and reload
  await pg.click('#undoBtn'); await pg.waitForTimeout(200);
  ok(!(await gameOver(pg)), 'Undo after the end brings the game back');
  const before = await turns(pg);
  await pg.reload(); await pg.waitForTimeout(400);
  ok(await turns(pg) === before && await pg.inputValue('#mode') === 'pvp', 'reloading the page restores the game and settings');
  await pg.context().close();

  /* ---- hint, keyboard, restart, switching sides, sound setting ---- */
  pg = await open(browser);
  await pg.click('#hintBtn');
  await pg.waitForSelector('.tile.hint-from', { timeout: 8000 });
  ok((await pg.textContent('#sub')).startsWith('Hint:') && await pg.locator('.tile.hint-to').count() === 1, 'Hint marks a move and names it');

  await pg.locator('.tile[tabindex="0"]').focus();
  await pg.keyboard.press('ArrowUp'); await pg.keyboard.press('Enter');
  ok(await pg.locator('.mark').count() > 0, 'keyboard: Enter selects the piece under the cursor');
  await pg.keyboard.press('ArrowUp'); await pg.keyboard.press('Enter'); await pg.waitForTimeout(120);
  ok(await turns(pg) >= 1, 'keyboard: arrow keys and Enter make a move');
  ok(await pg.locator('.tile[tabindex="0"]').count() === 1, 'keyboard: the board is a single tab stop');
  await idle(pg);
  ok((await pg.textContent('#live')).length > 5, 'moves are announced for screen readers');

  await move(pg, 37, 30); await idle(pg); await move(pg, 39, 32); await idle(pg);
  const t0 = await turns(pg);
  await pg.click('#newBtn');
  ok(await turns(pg) === t0 && (await pg.textContent('#newBtn')) !== 'New game', 'New game asks for a second press mid-game');
  await pg.click('#newBtn');
  ok(await turns(pg) === 0, 'the second press restarts');

  await pg.selectOption('#mode', 'ai-moon'); await pg.waitForTimeout(1500); await idle(pg);
  ok(await turns(pg) === 1 && (await pg.locator('#coords span').first().textContent()) === 'g', 'switching to Moon flips the board and the computer moves first');
  await pg.selectOption('#mode', 'pvp'); await pg.waitForTimeout(150);
  ok(await pg.locator('#level').isDisabled(), 'difficulty is disabled for two players');
  await pg.click('#soundBtn');
  await pg.reload(); await pg.waitForTimeout(300);
  ok(await pg.getAttribute('#soundBtn', 'aria-pressed') === 'false', 'the sound setting is remembered');
  await pg.context().close();

  /* ---- looking back over a game ---- */
  pg = await open(browser);
  await pg.selectOption('#mode', 'pvp');
  for (const [f, t] of [[38, 31], [10, 17], [44, 37], [2, 9]]) await move(pg, f, t);     // four quiet-ish opening moves
  const played = await turns(pg), liveStatus = await pg.textContent('#status');
  ok(played === 4, 'test setup: four turns played');
  await pg.evaluate(() => { document.getElementById('logBox').open = true; });
  await pg.locator('#log li button').nth(1).click(); await pg.waitForTimeout(350);
  ok((await pg.textContent('#status')) === 'Looking back: turn 2 of 4' && await pg.locator('#reviewNav').isVisible(), 'pressing a move in the log shows that turn');
  const posAt = async () => (await pg.$$eval('.piece', els => els.map(e => e.style.getPropertyValue('--r') + e.style.getPropertyValue('--c')).sort().join(' ')));
  const at2 = await posAt();
  await pg.click('#rvNext'); await pg.waitForTimeout(350);
  ok((await pg.textContent('#status')).includes('turn 3 of 4') && (await posAt()) !== at2, 'Forward steps one turn and the pieces move');
  await pg.click('#rvPrev'); await pg.waitForTimeout(350);
  ok((await posAt()) === at2, 'Back returns to the same position');
  await pg.click('#rvFirst'); await pg.waitForTimeout(350);
  ok((await pg.textContent('#sub')).startsWith('The starting position') && await pg.locator('#rvPrev').isDisabled(), 'Start shows the opening position');
  await tile(pg, 38).click({ force: true }); await pg.waitForTimeout(100);
  ok(await pg.locator('.mark').count() === 0 && await turns(pg) === played, 'the board cannot be changed while looking back');
  await pg.locator('#rvNext').focus(); await pg.keyboard.press('ArrowRight'); await pg.waitForTimeout(300);
  ok((await pg.textContent('#status')).includes('turn 1 of 4'), 'arrow keys step through as well');
  await pg.click('#rvDone'); await pg.waitForTimeout(300);
  ok((await pg.textContent('#status')) === liveStatus && !(await pg.locator('#reviewNav').isVisible()) && await turns(pg) === played, 'Done returns to the game exactly as it was');
  await move(pg, 37, 30);
  ok(await turns(pg) === played + 1, 'and play carries on');
  await pg.context().close();

  /* ---- right after the Throne wakes, the squares around it still take presses ---- */
  {
    // Nineteen quiet turns by two sensible players; the next quiet move brings the first collapse.
    const rand = rng(4); let G, gm, next;
    for (let tries = 0; tries < 200 && !next; tries++) {
      G = E.initial(); gm = [];
      while (G.winner === E.NONE && G.quiet < 19 && gm.length < 60) { const r = E.think(G, { depth: 2, margin: 60, random: rand }); gm.push(r.move); G = E.play(G, r.move); }
      if (G.winner === E.NONE && G.quiet === 19 && G.shrink === 0) {
        // want a collapse that leaves the next player a piece beside the Throne to press
        next = E.legalMoves(G).find(m => { if (m.fallSq >= 0 || E.fatal(G, m.m)) return false; const Q = E.play(G, m.m); return Q.winner === E.NONE && [16, 17, 18, 23, 25, 30, 31, 32].some(sq => Q.b[sq] && E.SIDE_OF[Q.b[sq]] === Q.turn); });
      }
    }
    ok(!!next, 'test setup: a game one quiet move from the first collapse');
    if (next) {
      const saved = JSON.stringify({ mode: 'pvp', level: 'normal', sound: false, danger: true, moves: gm, seen: true });
      pg = await open(browser, null, `try { localStorage.setItem('brink.v2', ${JSON.stringify(saved)}); } catch (e) {}`);
      await move(pg, next.from, next.to);
      const Q = E.play(G, next.m), beside = [16, 17, 18, 23, 25, 30, 31, 32].find(sq => Q.b[sq] && E.SIDE_OF[Q.b[sq]] === Q.turn);
      // The pulse ends at its widest and stays there until it is cleared at three seconds: press in that window.
      await pg.waitForTimeout(2700);
      ok(await pg.locator('.tile.throne.waking').count() === 1, 'the Throne is still pulsing a few seconds after it wakes');
      await tile(pg, beside).click({ force: true }); await pg.waitForTimeout(100);
      ok(await pg.getAttribute('.tile.sel', 'data-sq') === String(beside), 'a piece beside the Throne can be pressed while it pulses');
      await pg.context().close();
    }
  }

  /* ---- sharing a game as a link ---- */
  {
    const rand = rng(5), B49 = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLM';
    const codeOf = list => list.map(m => B49[m & 63] + B49[(m >> 6) & 63]).join('');
    let G = E.initial(); const own = [];                       // the visitor's own game: three turns in
    for (let i = 0; i < 3; i++) { const lm = E.legalMoves(G), m = lm[(rand() * lm.length) | 0]; own.push(m.m); G = E.play(G, m.m); }
    let H = E.initial(); const other = [];                     // somebody else's finished game
    while (H.winner === E.NONE) { const r = E.think(H, { depth: 2, margin: 80, random: rand }); other.push(r.move); H = E.play(H, r.move); }
    const saved = JSON.stringify({ mode: 'pvp', level: 'normal', sound: false, danger: true, moves: own, seen: true });
    // The visitor's own game goes in through the page and a reload, so every later check reads what the page itself stored.
    pg = await open(browser);
    await pg.evaluate(v => localStorage.setItem('brink.v2', v), saved);
    await pg.reload(); await pg.waitForTimeout(300);
    ok(await turns(pg) === 3, 'test setup: the visitor has a game of their own, three turns in');
    await pg.goto(PAGE_URL + '#g=' + codeOf(other)); await pg.waitForTimeout(300);        // same page, new address: no reload
    ok((await pg.textContent('#status')) === `Shared game: turn 0 of ${other.length}`, 'a shared link opens that game at its start');
    await pg.reload(); await pg.waitForTimeout(300);                                       // and the same on a fresh load
    ok((await pg.textContent('#status')) === `Shared game: turn 0 of ${other.length}`, 'and it opens the same way when the page loads with the link');
    ok(await pg.locator('#controlsCard').isHidden() && await turns(pg) === other.length, 'with its own move list, and the game controls out of the way');
    await pg.click('#rvNext'); await pg.waitForTimeout(300);
    ok((await pg.textContent('#status')).includes('turn 1 of'), 'it can be stepped through');
    await pg.click('#rvDone'); await pg.waitForTimeout(300);
    ok(await turns(pg) === 3 && /to move$/.test(await pg.textContent('#status')) && await pg.locator('#controlsCard').isVisible(), 'Done returns to the visitor\u2019s own game, untouched');
    ok(await pg.evaluate(() => location.hash) === '', 'and clears the link from the address');
    await pg.reload(); await pg.waitForTimeout(300);
    ok(await turns(pg) === 3, 'the visitor\u2019s saved game was never overwritten');
    // copying a link to the current game
    await pg.context().grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
    await pg.evaluate(() => { document.getElementById('logBox').open = true; });
    await pg.click('#shareBtn'); await pg.waitForTimeout(300);
    const want = PAGE_URL + '#g=' + codeOf(own);
    const clip = await pg.evaluate(() => navigator.clipboard.readText()).catch(() => '');
    const box = await pg.locator('#shareBox').isVisible() ? await pg.inputValue('#shareBox') : '';
    ok(clip === want || box === want, 'Copy a link gives an address that encodes the game');
    // a link that is not a game is ignored
    await pg.goto(PAGE_URL + '#g=zzzz'); await pg.reload(); await pg.waitForTimeout(300);
    ok(await turns(pg) === 3 && !(await pg.textContent('#status')).startsWith('Shared'), 'a broken link falls back to the visitor\u2019s own game');
    await pg.context().close();
  }

  /* ---- the after-game coach ---- */
  {
    // A finished game in which Sun (the "player") looks one turn ahead and Moon four: Sun will have slipped somewhere.
    const rand = rng(31); let G = E.initial(); const gm = [];
    while (G.winner === E.NONE) { const r = E.think(G, G.turn === 0 ? { depth: 1, margin: 200, random: rand } : { depth: 4, margin: 0, random: rand }); gm.push(r.move); G = E.play(G, r.move); }
    ok(G.winner === 1, 'test setup: the weaker side lost');
    const saved = JSON.stringify({ mode: 'ai-sun', level: 'hard', sound: false, danger: true, moves: gm, counted: true, seen: true });
    pg = await open(browser, null, `try { localStorage.setItem('brink.v2', ${JSON.stringify(saved)}); } catch (e) {}`);
    ok(await pg.locator('#coachBtn').isVisible() && (await pg.textContent('#coachBtn')) === 'Biggest slip', 'after a game against the computer the coach is offered');
    await pg.click('#coachBtn');
    await pg.waitForFunction(() => document.getElementById('status').textContent.startsWith('Looking back'), null, { timeout: 60000 });
    ok(/^Here is the slip/.test(await pg.textContent('#sub')), 'the coach opens the turn where the game slipped');
    ok(await pg.locator('.tile.hint-from').count() === 1 && await pg.locator('.tile.hint-to').count() === 1, 'and outlines the stronger move');
    const slipTurn = +(await pg.textContent('#status')).match(/turn (\d+)/)[1];
    ok(slipTurn % 2 === 0, 'the slip is one of the player\u2019s own moves');
    await pg.click('#rvDone'); await pg.waitForTimeout(150);
    await pg.click('#coachBtn'); await pg.waitForTimeout(200);
    ok((await pg.textContent('#status')).includes(`turn ${slipTurn} of`), 'the finding is kept: pressing again shows it at once');
    await pg.click('#rvDone'); await pg.waitForTimeout(150);
    ok(await pg.locator('.tile.hint-from').count() === 0, 'the outline is gone once back in the game');
    await pg.selectOption('#mode', 'pvp'); await pg.waitForTimeout(100);
    ok(await pg.locator('#coachBtn').isHidden(), 'no coach for two-player games');
    await pg.context().close();
  }

  /* ---- lessons ---- */
  pg = await open(browser);
  ok(await pg.locator('#firstTime').isVisible(), 'first visit: the lessons are offered');
  await pg.click('#learnBtn2');
  ok((await pg.textContent('#status')).startsWith('Lesson 1 of') && !(await pg.locator('#controlsCard').isVisible()), 'lessons open, game controls step aside');
  ok(await pg.evaluate(() => document.activeElement.classList.contains('tile')), 'keyboard focus moves to the board when the pressed button disappears');
  const total = +(await pg.textContent('#status')).match(/of (\d+)/)[1];
  // lesson 1: a wrong sort of move is refused with an explanation
  await tile(pg, E.sqOf('d1')).click({ force: true }); await tile(pg, E.sqOf('c1')).click({ force: true }); await pg.waitForTimeout(100);
  ok(await pg.locator('#sub.alert').count() === 1 && (await pg.textContent('#lsNext')) === 'Skip', 'a move that misses the point is refused and explained');
  for (let i = 0; i < total; i++) {
    let label = 'Skip';
    for (let guard = 0; guard < 12 && label === 'Skip'; guard++) {
      await pg.waitForFunction(() => document.getElementById('statusCard').dataset.sol || document.getElementById('lsNext').textContent !== 'Skip', null, { timeout: 6000 }).catch(() => {});
      label = await pg.textContent('#lsNext');
      if (label !== 'Skip') break;
      const sol = (await pg.getAttribute('#statusCard', 'data-sol')).split(',');
      if (sol.length < 2) break;
      await tile(pg, E.sqOf(sol[0])).click({ force: true }); await tile(pg, E.sqOf(sol[1])).click({ force: true });
      await pg.waitForTimeout(120);
      label = await pg.textContent('#lsNext');
    }
    ok(label === (i === total - 1 ? 'Play a game' : 'Next lesson'), `lesson ${i + 1} of ${total} can be completed (${(await pg.textContent('#status')).split(': ')[1]})`);
    ok((await pg.textContent('#sub')).length > 20, `lesson ${i + 1} ends with an explanation`);
    if (i < total - 1) await pg.click('#lsNext');
  }
  await pg.click('#lsNext'); await pg.waitForTimeout(200);
  ok((await pg.textContent('#status')).startsWith('Your move') && await pg.locator('#controlsCard').isVisible() && await turns(pg) === 0, 'after the last lesson a real game starts');
  ok((await pg.textContent('#goalsHead')) === 'Goals (1 of 12)', 'finishing the lessons is the first goal reached');
  // leaving lessons part-way gives the game back as it was
  await move(pg, 38, 31); await idle(pg);
  const mid = await turns(pg), piecesBefore = await pg.locator('.piece').count();
  await pg.click('#learnBtn'); await pg.waitForTimeout(100);
  await pg.click('#lsNext'); await pg.click('#lsExit'); await pg.waitForTimeout(200);
  ok(await turns(pg) === mid && await pg.locator('.piece').count() === piecesBefore && (await pg.textContent('#status')).startsWith('Your move'), 'leaving the lessons restores the game in progress');
  await pg.reload(); await pg.waitForTimeout(300);
  ok(await turns(pg) === mid && !(await pg.locator('#firstTime').isVisible()), 'and it is still saved; the lessons offer is not repeated');
  await pg.context().close();

  /* ---- puzzles ---- */
  pg = await open(browser);
  await pg.click('#puzzlesBtn'); await pg.waitForTimeout(200);
  ok(/^Puzzle 1 of \d+: win in \d/.test(await pg.textContent('#status')), 'puzzles open');
  const nPuzzles = +(await pg.textContent('#status')).match(/of (\d+)/)[1];
  const hinted = async () => ({ from: +(await pg.getAttribute('.tile.hint-from', 'data-sq')), to: +(await pg.getAttribute('.tile.hint-to', 'data-sq')) });
  const puzzleIdle = () => pg.waitForFunction(() => !document.getElementById('lsShow').disabled || document.getElementById('lsShow').hidden, null, { timeout: 15000 });
  // a wrong first move is refused
  await pg.click('#lsShow'); await pg.waitForSelector('.tile.hint-to');
  const ans = await hinted();
  let wrongTried = false;
  for (const [r, c] of await pg.$$eval('.piece.sun', els => els.map(e => [+e.style.getPropertyValue('--r'), +e.style.getPropertyValue('--c')]))) {
    await pg.locator('.tile').nth(r * 7 + c).click({ force: true });
    const targets = await pg.$$eval('.tile', ts => ts.filter(t => t.querySelector('.mark')).map(t => +t.dataset.sq));
    const bad = targets.find(t => !(r * 7 + c === ans.from && t === ans.to));
    if (bad !== undefined) { await tile(pg, bad).click({ force: true }); wrongTried = true; break; }
  }
  await pg.waitForTimeout(150);
  ok(wrongTried && await pg.locator('#sub.alert').count() === 1 && (await pg.textContent('#lsNext')) === 'Skip', 'a wrong first move is refused');
  // solve the first three with "Show me" each step, then skip to the last and solve that
  const solve = async () => {
    for (let guard = 0; guard < 8; guard++) {
      await puzzleIdle();
      if (await pg.locator('#lsShow').isHidden()) return true;
      await pg.click('#lsShow'); await pg.waitForSelector('.tile.hint-to', { timeout: 8000 });
      const h = await hinted();
      await tile(pg, h.from).click({ force: true }); await tile(pg, h.to).click({ force: true });
      await pg.waitForTimeout(200);
    }
    return false;
  };
  for (let i = 0; i < 3; i++) {
    ok(await solve() && /^Solved/.test(await pg.textContent('#sub')), `puzzle ${i + 1} can be solved with Show me`);
    ok((await pg.textContent('#lsNext')) === 'Next puzzle', 'and the next one is offered');
    await pg.click('#lsNext'); await pg.waitForTimeout(150);
  }
  for (let i = 3; i < nPuzzles - 1; i++) await pg.click('#lsNext');
  ok((await pg.textContent('#status')).startsWith(`Puzzle ${nPuzzles} of`), 'Skip walks to the last puzzle');
  ok(await solve() && (await pg.textContent('#lsNext')) === 'Done', 'the last puzzle (a longer one) can be solved too');
  await pg.click('#lsNext'); await pg.waitForTimeout(200);
  ok((await pg.textContent('#status')).startsWith('Your move') && (await pg.textContent('#puzzlesBtn')) === `Puzzles (4 of ${nPuzzles} solved)`, 'leaving puzzles returns to the game and shows the tally');
  await pg.reload(); await pg.waitForTimeout(300);
  ok((await pg.textContent('#puzzlesBtn')) === `Puzzles (4 of ${nPuzzles} solved)`, 'the tally is remembered');
  await pg.context().close();

  /* ---- looking at an enemy piece ---- */
  pg = await open(browser);
  await tile(pg, 9).click();                                 // a Moon Scout
  ok(await pg.locator('.mark.ghost').count() > 0 && await pg.locator('.tile.sel.peek').count() === 1, 'pressing an enemy piece shows where it could go');
  await pg.locator('.tile:has(.mark.ghost)').first().click({ force: true }); await pg.waitForTimeout(100);
  ok(await turns(pg) === 0 && await pg.locator('.mark').count() === 0, 'those marks are for looking only');
  await pg.context().close();

  /* ---- a move that loses at once takes two presses ---- */
  {
    // Find, by random play, a two-player position where one piece has both a losing and a safe move.
    const rand = rng(99); let found = null;
    for (let g = 0; g < 400 && !found; g++) {
      let P = E.initial(); const played = [];
      while (P.winner === E.NONE && played.length < 60 && !found) {
        const all = E.legalMoves(P), bad = all.filter(m => E.fatal(P, m.m));
        const pick = bad.find(m => all.some(x => x.from === m.from && !E.fatal(P, x.m)));
        if (pick && bad.length < all.length) { found = { moves: played.slice(), from: pick.from, to: pick.to }; break; }
        const m = all[(rand() * all.length) | 0]; played.push(m.m); P = E.play(P, m.m);
      }
    }
    ok(!!found, 'test setup: found a position with a losing move');
    if (found) {
      const saved = JSON.stringify({ mode: 'pvp', level: 'normal', sound: false, danger: true, moves: found.moves });
      pg = await open(browser, null, `try { localStorage.setItem('brink.v2', ${JSON.stringify(saved)}); } catch (e) {}`);
      const t0 = await turns(pg);
      await tile(pg, found.from).click({ force: true });
      ok(await pg.locator('.mark .bang').count() > 0, 'losing moves are badged');
      await tile(pg, found.to).click({ force: true }); await pg.waitForTimeout(100);
      ok(await turns(pg) === t0 && await pg.locator('.mark.armed').count() === 1 && await pg.locator('#sub.alert').count() === 1, 'the first press explains instead of moving');
      ok(/again/.test(await pg.textContent('#sub')), 'and says how to go ahead anyway');
      await tile(pg, found.to).click({ force: true }); await pg.waitForTimeout(150);
      ok(await turns(pg) === t0 + 1, 'the second press plays it');
      // with warnings off there are no badges and one press is enough
      await pg.click('#undoBtn'); await pg.waitForTimeout(100);
      await pg.uncheck('#dangerChk');
      await tile(pg, found.from).click({ force: true });
      ok(await pg.locator('.mark .bang').count() === 0, 'warnings off: no badges');
      await tile(pg, found.to).click({ force: true }); await pg.waitForTimeout(150);
      ok(await turns(pg) === t0 + 1, 'warnings off: one press plays it');
      await pg.context().close();
    }
  }

  /* ---- goals ---- */
  {
    // A game Sun wins by shoving the Crown off, saved one move short so the test can make the winning move.
    const rand = rng(17); let gm, last;
    for (let tries = 0; tries < 60 && !last; tries++) {
      let G = E.initial(); gm = [];
      while (G.winner === E.NONE) { const r = E.think(G, G.turn === 0 ? { depth: 4, margin: 10, random: rand } : { depth: 1, margin: 250, random: rand }); gm.push(r.move); G = E.play(G, r.move); }
      if (G.winner === 0 && G.reason === E.R.CROWN) last = E.describe(E.initial(), 0) && gm[gm.length - 1];
    }
    ok(!!last, 'test setup: a game Sun wins by shoving the Crown off');
    if (last) {
      const saved = JSON.stringify({ mode: 'ai-sun', level: 'easy', sound: false, danger: false, moves: gm.slice(0, -1), seen: true });
      // Put the saved game in from the page itself and reload, so that later reloads really test what the page stored.
      pg = await open(browser);
      await pg.evaluate(v => localStorage.setItem('brink.v2', v), saved);
      await pg.reload(); await pg.waitForTimeout(300);
      ok((await pg.textContent('#goalsHead')) === 'Goals (0 of 12)' && await turns(pg) === gm.length - 1, 'goals start empty');
      await move(pg, last & 63, (last >> 6) & 63); await pg.waitForTimeout(300);
      ok((await pg.textContent('#status')) === 'You win!' && /Goals? reached: .*win a game against the computer/.test(await pg.textContent('#sub')), 'a first win is named as a goal reached');
      const n = +(await pg.textContent('#goalsHead')).match(/\((\d+) of/)[1];
      ok(n >= 2 && await pg.locator('#goals li.got').count() === n, 'the goals list ticks them off');
      await pg.reload(); await pg.waitForTimeout(300);
      ok((await pg.textContent('#goalsHead')) === `Goals (${n} of 12)`, 'and remembers them');
      await pg.context().close();
    }
  }

  /* ---- watching the computer play itself ---- */
  pg = await open(browser);
  await pg.selectOption('#level', 'normal');
  await pg.selectOption('#mode', 'watch');
  await pg.waitForFunction(() => document.querySelectorAll('#log li').length >= 3, null, { timeout: 20000 });
  ok(/^(Sun|Moon) is thinking$/.test(await pg.textContent('#status')), 'watch mode: the computer plays both sides');
  ok(await pg.locator('#undoBtn').isDisabled() && await pg.locator('#hintBtn').isDisabled(), 'watch mode: nothing to undo or hint');
  await tile(pg, 38).click({ force: true }); await pg.waitForTimeout(100);
  ok(await pg.locator('.mark').count() === 0, 'watch mode: the board is not the player\u2019s to move');
  await pg.selectOption('#mode', 'pvp'); await pg.waitForTimeout(900);
  const frozen = await turns(pg); await pg.waitForTimeout(1200);
  ok(await turns(pg) === frozen && /to move$/.test(await pg.textContent('#status')), 'switching to two players stops the computer and hands over the game');
  await pg.context().close();

  /* ---- dragging a piece with the mouse ---- */
  pg = await open(browser);
  {
    const centre = async sq => { const r = await tile(pg, sq).boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
    const dragTo = async (from, to) => {
      const [x1, y1] = await centre(from), [x2, y2] = await centre(to);
      await pg.mouse.move(x1, y1); await pg.mouse.down();
      await pg.mouse.move((x1 + x2) / 2, (y1 + y2) / 2, { steps: 4 });
      const mid = await pg.locator('.piece.dragging').count();
      await pg.mouse.move(x2, y2, { steps: 4 }); await pg.mouse.up(); await pg.waitForTimeout(150);
      return mid;
    };
    const lifted = await dragTo(38, 31);                       // Sun Scout d2 to d3
    ok(lifted === 1, 'a dragged piece follows the mouse');
    ok(await turns(pg) >= 1 && await pg.locator('.piece.dragging').count() === 0, 'dropping it on a marked square makes the move');
    await idle(pg);
    const before = await turns(pg);
    await dragTo(44, 24);                                      // Sun Ram c1 to the Throne: not a legal move
    ok(await turns(pg) === before && await pg.locator('.piece.dragging').count() === 0, 'dropping it anywhere else puts it back');
    await tile(pg, 37).click();                                // the piece is still selected, a plain press on a marked square works
    await pg.waitForTimeout(150);
    ok(await turns(pg) === before + 1, 'and presses still work straight after a drag');
  }
  await pg.context().close();

  /* ---- sound effects are scheduled, and muting stops them ---- */
  pg = await open(browser, null, () => {
    window.__osc = 0;
    const C = window.AudioContext, o = C.prototype.createOscillator;
    C.prototype.createOscillator = function () { window.__osc++; return o.call(this); };
  });
  await move(pg, 38, 31);
  ok(await pg.evaluate(() => window.__osc) >= 1, 'a move plays a sound');
  await idle(pg); await pg.waitForTimeout(100);
  const n1 = await pg.evaluate(() => window.__osc);
  await pg.click('#soundBtn');
  await move(pg, 39, 32); await idle(pg); await pg.waitForTimeout(100);
  ok(await pg.evaluate(() => window.__osc) === n1, 'muted: no sounds');
  await pg.context().close();

  /* ---- fallbacks ---- */
  pg = await open(browser, null, () => { window.Worker = undefined; });
  await pg.selectOption('#level', 'expert');
  await move(pg, 38, 31); await idle(pg);
  ok(await turns(pg) === 2, 'without background threads the computer still replies');
  await pg.context().close();
  pg = await open(browser, null, () => { Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } }); });
  await move(pg, 38, 31); await idle(pg);
  ok(await turns(pg) === 2, 'with storage blocked the game still works');
  await pg.context().close();

  /* ---- phones ---- */
  for (const dev of ['iPhone 13', 'iPhone SE']) {
    pg = await open(browser, { ...devices[dev] });
    await tile(pg, 44).click(); await pg.waitForTimeout(200);
    const m = await pg.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      boardBottom: document.getElementById('board').getBoundingClientRect().bottom, vh: innerHeight,
      tile: document.querySelector('.tile').getBoundingClientRect().width,
    }));
    ok(m.overflow === 0, `${dev}: no sideways scrolling`);
    ok(m.boardBottom <= m.vh + 8, `${dev}: status and board fit on the first screen (${Math.round(m.boardBottom)} of ${m.vh})`);
    ok(m.tile >= 32, `${dev}: squares are big enough to tap (${Math.round(m.tile)}px)`);
    await pg.context().close();
  }

  // a phone on its side
  pg = await open(browser, { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  {
    const m = await pg.evaluate(() => { const r = document.getElementById('board').getBoundingClientRect(); return { top: r.top, bottom: r.bottom, vh: innerHeight, overflow: document.documentElement.scrollWidth - innerWidth }; });
    ok(m.top >= 0 && m.bottom <= m.vh && m.overflow === 0, `phone on its side: the whole board is on screen (${Math.round(m.top)} to ${Math.round(m.bottom)} of ${m.vh})`);
  }
  await pg.context().close();

  ok(errs.length === 0, 'no page errors: ' + errs.slice(0, 3).join(' | '));
  console.log(`interface: ${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
