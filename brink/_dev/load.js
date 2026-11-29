// The game is one file, ../index.html, and it is the only copy of the code.
// These helpers pull the engine straight out of that file so the tests check what actually ships.
const fs = require('fs'), path = require('path');
const PAGE = path.resolve(__dirname, '..', 'index.html');
function scripts(file) {
  const html = fs.readFileSync(file || PAGE, 'utf8');
  return [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
}
// Returns the BrinkEngine factory. Call it with rule overrides to try variants: loadEngine()({ hold: 3 }).
function loadEngine(file) { return new Function(scripts(file)[0] + '\nreturn BrinkEngine;')(); }
function rng(seed) { let s = seed | 0 || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 1e9) / 1e9; }; }
module.exports = { PAGE, PAGE_URL: 'file://' + PAGE, scripts, loadEngine, rng };
