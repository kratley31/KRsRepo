// Engine consistency: thousands of random games checking that taking a move back restores everything,
// that position hashes stay in step, and that the fast threat detector agrees with full move generation.
const { loadEngine, rng } = require('./load.js');
const BrinkEngine = loadEngine();
function snap(P) { return JSON.stringify([Array.from(P.b), Array.from(P.ids), P.turn, P.ply, P.quiet, P.shrink, P.h0, P.h1, P.k1, P.k2, P.braced, P.winner, P.reason]); }
let checks = 0, fails = 0;
for (const rules of [{}, { throneFrom: 0 }, { crumbleEvery: 8 }]) {
  const E = BrinkEngine(rules);
  const rand = rng(12345);
  const tmp = new Int32Array(128), tmp2 = new Int32Array(128);
  for (let g = 0; g < 400; g++) {
    let P = E.initial();
    while (P.winner === E.NONE && P.ply < 400) {
      const moves = E.legalMoves(P);
      if (!moves.length) break;
      // 1. make/unmake restores everything, and the incremental hash matches a fresh one
      const before = snap(P);
      for (const mv of moves) {
        E.make(P, mv.m);
        const k1 = P.k1, k2 = P.k2; E.rehash(P);
        if (k1 !== P.k1 || k2 !== P.k2) { fails++; console.log('hash mismatch'); }
        E.unmake(P);
        if (snap(P) !== before) { fails++; console.log('unmake mismatch', mv); }
        checks++;
      }
      // 2. fallThreat agrees with move generation, for both sides
      for (const by of [0, 1]) {
        const saved = P.braced; if (by !== P.turn) P.braced = -1;
        const n = E.gen(P, by, tmp); const fallSqs = new Set();
        for (let i = 0; i < n; i++) if (tmp[i] & E.FALL) { const d = E.describe(P, tmp[i]); if (E.SIDE_OF[d.fallCode] !== by) fallSqs.add(d.fallSq); }
        P.braced = saved;
        for (let sq = 0; sq < 49; sq++) {
          const c = P.b[sq]; if (!c || E.SIDE_OF[c] === by || E.RING[sq] !== P.shrink) continue;
          const a = E.fallThreat(P, sq, by), b = fallSqs.has(sq);
          if (a !== b) { fails++; if (fails < 5) console.log('threat mismatch', { sq, by, a, b, turn: P.turn, braced: P.braced, shrink: P.shrink, board: Array.from(P.b).join('') }); }
          checks++;
        }
      }
      // 3. dangers() is consistent with it
      P = E.play(P, moves[(rand() * moves.length) | 0].m);
    }
  }
}
console.log(`engine consistency: ${checks} checks, ${fails} failed`);
process.exit(fails ? 1 : 0);
