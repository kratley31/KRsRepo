// Computer-vs-computer matches, for checking balance and trying rule changes.
// Usage: node match.js '<rules json>' <depthSun> <depthMoon> <games> [seed] [marginSun] [marginMoon]
// A depth can also be a thinking time, written t1200 for 1.2 seconds.
// Example: node match.js '{}' 4 4 100        (100 games, both sides looking 4 turns ahead, shipped rules)
//          node match.js '{"hold":3}' 4 4 100  (same, but the Throne must be held for 3 turns)
const { loadEngine, rng } = require('./load.js');
const BrinkEngine = loadEngine();
const RN = ['none', 'crown', 'throne', 'crumble', 'both', 'clock', 'stuck'];
function playGame(E, oS, oM, rand, verbose) {
  let P = E.initial();
  const info = { falls: 0, collapseLoss: [0, 0], log: [] };
  while (P.winner === E.NONE && P.ply < 1000) {
    const o = P.turn === 0 ? oS : oM;
    const r = E.think(P, Object.assign({ random: rand }, o));
    const Q = E.play(P, r.move);
    if (Q.last.fallen) info.falls++;
    if (Q.last.collapsed) for (const c of Q.last.collapsed) info.collapseLoss[E.SIDE_OF[c.code]]++;
    if (verbose) info.log.push(`${P.ply} ${'SM'[P.turn]} ${E.NAME[E.TYPE_OF[Q.last.moverCode]]} ${Q.last.from}->${Q.last.to}${Q.last.shove ? ' shove' + Q.last.pushed : ''}${Q.last.fallen ? ' FALL ' + E.NAME[E.TYPE_OF[Q.last.fallen.code]] : ''}${Q.last.collapsed ? ' COLLAPSE ' + Q.last.collapsed.map(c => 'SM'[E.SIDE_OF[c.code]] + E.NAME[E.TYPE_OF[c.code]]).join(',') : ''} (${r.score})`);
    P = Q;
  }
  return { winner: P.winner, reason: RN[P.reason], plies: P.ply, shrink: P.shrink, falls: info.falls, collapseLoss: info.collapseLoss, log: info.log };
}
if (require.main === module) {
  // A depth like "t1200" means "think for 1200 ms" instead of a fixed number of turns ahead.
  const lvl = (a, margin) => /^t/.test(a || '') ? { time: +a.slice(1), margin } : { depth: +a || 3, margin };
  const rules = JSON.parse(process.argv[2] || '{}'), dS = process.argv[3], dM = process.argv[4], games = +process.argv[5] || 20, seed = +process.argv[6] || 1;
  const mS = process.argv[7] !== undefined ? +process.argv[7] : 20, mM = process.argv[8] !== undefined ? +process.argv[8] : 20;
  const E = BrinkEngine(rules), rand = rng(seed * 7919);
  const res = { S: 0, M: 0, D: 0 }, how = {}, plies = [], falls = [], closs = [0, 0];
  for (let g = 0; g < games; g++) {
    const r = playGame(E, lvl(dS, mS), lvl(dM, mM), rand);
    const w = r.winner === 0 ? 'S' : r.winner === 1 ? 'M' : 'D'; res[w]++;
    const key = `${w}:${r.reason}@${r.shrink}`; how[key] = (how[key] || 0) + 1;
    plies.push(r.plies); falls.push(r.falls); closs[0] += r.collapseLoss[0]; closs[1] += r.collapseLoss[1];
  }
  const avg = a => (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1);
  console.log(JSON.stringify({ rules, dS, dM, games, res, how, avgPlies: avg(plies), avgFalls: avg(falls), collapseLossPerGame: closs.map(x => (x / games).toFixed(1)) }));
}
module.exports = { playGame, rng };
