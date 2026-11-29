// Home-made accessibility checks (no outside tools): every control has a name, and text has enough contrast
// against what is behind it, in light and dark mode and in each of the page's modes. Not part of run_all.
// Usage: node a11y_test.js
const { chromium } = require('playwright');
const { PAGE_URL } = require('./load.js');

// Runs in the page. Returns { unnamed: [...], lowContrast: [...] }.
function audit() {
  const parse = c => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,/]+/).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  const lum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
  const over = (top, under) => ({ r: top.r * top.a + under.r * (1 - top.a), g: top.g * top.a + under.g * (1 - top.a), b: top.b * top.a + under.b * (1 - top.a), a: 1 });
  // The colour behind an element: its own and its ancestors' backgrounds, composited onto white.
  function backdrop(el) {
    const stack = [];
    for (let e = el; e; e = e.parentElement) { const c = parse(getComputedStyle(e).backgroundColor); if (c && c.a > 0) { stack.push(c); if (c.a === 1) break; } }
    let col = { r: 255, g: 255, b: 255, a: 1 };
    for (let i = stack.length - 1; i >= 0; i--) col = over(stack[i], col);
    return col;
  }
  const visible = el => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05; };
  const out = { unnamed: [], lowContrast: [] };
  for (const el of document.querySelectorAll('button, select, input, a, summary')) {
    if (!visible(el) || el.disabled) continue;
    const name = (el.getAttribute('aria-label') || el.textContent || '').trim() || (el.labels && el.labels[0] && el.labels[0].textContent.trim()) || el.title;
    if (!name) out.unnamed.push(el.id || el.className || el.tagName);
  }
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const seen = new Set();
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!n.textContent.trim()) continue;
    const el = n.parentElement;
    if (!el || seen.has(el) || !visible(el) || el.closest('[aria-hidden="true"], .sr, script, style, noscript')) continue;
    if (el.closest('button') && el.closest('button').disabled) continue;        // disabled controls are exempt
    if (el.closest('select') && el.closest('select').disabled) continue;
    seen.add(el);
    const s = getComputedStyle(el), fg = parse(s.color); if (!fg) continue;
    let opacity = 1; for (let e = el; e; e = e.parentElement) opacity *= +getComputedStyle(e).opacity;
    const bg = backdrop(el), col = over({ r: fg.r, g: fg.g, b: fg.b, a: fg.a * opacity }, bg);
    const l1 = lum(col), l2 = lum(bg), ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    const px = parseFloat(s.fontSize), bold = +s.fontWeight >= 700, large = px >= 24 || (bold && px >= 18.66);
    if (ratio < (large ? 3 : 4.5)) out.lowContrast.push(`${ratio.toFixed(2)} "${n.textContent.trim().slice(0, 28)}" (${el.id || el.className || el.tagName}, ${Math.round(px)}px${bold ? ' bold' : ''})`);
  }
  return out;
}

(async () => {
  const browser = await chromium.launch();
  let problems = 0;
  for (const scheme of ['light', 'dark']) {
    const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 }, colorScheme: scheme });
    const pg = await ctx.newPage();
    await pg.goto(PAGE_URL); await pg.waitForTimeout(300);
    const check = async where => {
      const r = await pg.evaluate(audit);
      for (const u of r.unnamed) { problems++; console.log(`${scheme} / ${where}: control with no name: ${u}`); }
      for (const c of [...new Set(r.lowContrast)]) { problems++; console.log(`${scheme} / ${where}: low contrast ${c}`); }
    };
    await check('start');
    await pg.locator('.tile[data-sq="44"]').click(); await pg.locator('.tile[data-sq="43"]').click(); await pg.waitForTimeout(200);   // a losing move: alert text
    await check('warning shown');
    await pg.evaluate(() => { document.getElementById('logBox').open = true; });
    await pg.locator('.tile[data-sq="44"]').click({ force: true }); await pg.locator('.tile[data-sq="37"]').click({ force: true });
    await pg.waitForFunction(() => document.getElementById('thinking').hidden); await pg.waitForTimeout(200);
    await check('mid-game with the log open');
    await pg.locator('#log li button').first().click(); await pg.waitForTimeout(200);
    await check('looking back');
    await pg.click('#rvDone');
    await pg.click('#lessonsBtn'); await pg.waitForTimeout(300);
    await check('lesson');
    await pg.locator('.tile[data-sq="45"]').click({ force: true }); await pg.locator('.tile[data-sq="44"]').click({ force: true }); await pg.waitForTimeout(150);
    await check('lesson, wrong move');
    await pg.click('#lsExit'); await pg.click('#puzzlesBtn'); await pg.waitForTimeout(300);
    await check('puzzle');
    await ctx.close();
  }
  console.log(`accessibility: ${problems} problems`);
  await browser.close();
  process.exit(problems ? 1 : 0);
})();
