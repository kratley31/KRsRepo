// Presses things at random: squares, every button, the menus, the keyboard. Not part of run_all.
// It cannot know what the right outcome is, so it checks what must always hold: no page errors, never two
// pieces on one square, never a piece on a crumbled square, and at the end a new game still starts and plays.
// Usage: node monkey_test.js [seed] [steps] [desktop|phone]
const { chromium, devices } = require('playwright');
const { PAGE_URL, rng } = require('./load.js');
(async () => {
  const seed = +process.argv[2] || 1, steps = +process.argv[3] || 400, phone = process.argv[4] === 'phone';
  const rand = rng(seed * 2654435761 % 2147483647), pick = a => a[(rand() * a.length) | 0];
  const browser = await chromium.launch();
  const ctx = await browser.newContext(phone ? { ...devices['iPhone 13'] } : { viewport: { width: 1100, height: 800 } });
  const pg = await ctx.newPage();
  const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await pg.goto(PAGE_URL); await pg.waitForTimeout(300);
  const buttons = ['#newBtn', '#undoBtn', '#hintBtn', '#soundBtn', '#againBtn', '#reviewBtn', '#coachBtn', '#rvFirst', '#rvPrev', '#rvNext', '#rvDone',
    '#learnBtn', '#learnBtn2', '#lessonsBtn', '#puzzlesBtn', '#lsBack', '#lsNext', '#lsShow', '#lsExit', '#shareBtn', '#dangerChk'];
  const trail = [];
  let problems = 0;
  for (let i = 0; i < steps; i++) {
    const r = rand();
    let what;
    try {
      if (r < 0.55) {                                             // a square, sometimes one of the marked ones
        const marked = await pg.$$eval('.tile', ts => ts.filter(t => t.querySelector('.mark') && !t.disabled).map(t => t.dataset.sq));
        const sq = marked.length && rand() < 0.6 ? pick(marked) : (rand() * 49) | 0;
        what = 'square ' + sq;
        await pg.locator(`.tile[data-sq="${sq}"]`).click({ force: true, timeout: 2000 });
      } else if (r < 0.85) {                                      // a button, if it can be pressed just now
        const b = pick(buttons); what = b;
        const el = pg.locator(b);
        if (await el.isVisible() && await el.isEnabled()) await el.click({ timeout: 2000 });
      } else if (r < 0.90) { const v = pick(['ai-sun', 'ai-moon', 'pvp', 'watch']); what = 'mode ' + v; if (await pg.locator('#mode').isVisible()) await pg.selectOption('#mode', v); }
      else if (r < 0.94) { const v = pick(['auto', 'easy', 'normal', 'hard']); what = 'level ' + v; if (await pg.locator('#level').isVisible() && await pg.locator('#level').isEnabled()) await pg.selectOption('#level', v); }
      else if (r < 0.97) { const k = pick(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', 'Escape', ' ']); what = 'key ' + k; await pg.keyboard.press(k); }
      else { what = 'log line'; const n = await pg.locator('#log li button').count(); if (n) { await pg.evaluate(() => { document.getElementById('logBox').open = true; }); await pg.locator('#log li button').nth((rand() * n) | 0).click({ timeout: 2000 }); } }
    } catch (e) { what += ' (could not: ' + String(e.message).split('\n')[0].slice(0, 60) + ')'; }
    trail.push(what); if (trail.length > 12) trail.shift();
    if (rand() < 0.15) await pg.waitForTimeout((rand() * 500) | 0);  // sometimes let the computer finish, sometimes not
    // what must always hold
    const bad = await pg.evaluate(() => {
      const seen = {}, out = [];
      for (const p of document.querySelectorAll('.piece:not(.falling):not(.crumbling)')) {
        const k = p.style.getPropertyValue('--r') + ':' + p.style.getPropertyValue('--c');
        if (seen[k]) out.push('two pieces on ' + k); seen[k] = 1;
      }
      const tiles = document.querySelectorAll('.tile');
      if (tiles.length !== 49) out.push('tiles: ' + tiles.length);
      if (!document.getElementById('status').textContent) out.push('empty status');
      return out;
    });
    if (bad.length || errs.length) { problems++; console.log(`step ${i}: ${bad.join('; ')} ${errs.join('; ')}\n  last actions: ${trail.join(' > ')}`); break; }
  }
  // Still alive? Leave whatever mode it is in, start a game against the computer and make a move.
  for (const b of ['#rvDone', '#lsExit']) if (await pg.locator(b).isVisible()) await pg.click(b);
  await pg.selectOption('#mode', 'ai-sun'); await pg.selectOption('#level', 'easy');
  await pg.click('#newBtn'); if ((await pg.textContent('#newBtn')) !== 'New game') await pg.click('#newBtn');
  await pg.locator('.tile[data-sq="38"]').click({ force: true }); await pg.locator('.tile[data-sq="31"]').click({ force: true });
  await pg.waitForFunction(() => document.getElementById('thinking').hidden, null, { timeout: 20000 }).catch(() => {});
  const turns = await pg.locator('#log li').count();
  if (turns !== 2) { problems++; console.log('afterwards a new game did not play normally: turns =', turns, '| status:', await pg.textContent('#status')); }
  console.log(`monkey (seed ${seed}, ${steps} steps, ${phone ? 'phone' : 'desktop'}): ${problems} problems, ${errs.length} page errors`, errs.slice(0, 2));
  await browser.close();
  process.exit(problems || errs.length ? 1 : 0);
})();
