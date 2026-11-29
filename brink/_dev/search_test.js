// Checks the engine's exact search against plain brute force on small made-up positions, where every line
// can simply be played out. For each first move:
//   - whatever the engine claims ("forced win in k", "forced loss in k") must be true by brute force;
//   - whatever brute force finds within one turn less than the depth searched, the engine must find too.
// (At the very last turn of its depth the engine may not notice a player left with no legal move; it sees
// that one turn later. The page always searches a turn deeper than it needs for that reason.)
// Not part of run_all (it takes a minute or two).
// Usage: node search_test.js [positions] [seed] [extra depth]
const { loadEngine, rng } = require('./load.js');
const E = loadEngine()();
const { NONE, DRAW, MATE } = E;
const N = +process.argv[2] || 300, rand = rng((+process.argv[3] || 1) * 48271), deeper = +process.argv[4] || 0;
const buf = [];
for (let i = 0; i < 16; i++) buf.push(new Int32Array(128));

// Value for the side to move, by brute force: +k a win that lands k turns from here, -k a loss, 0 neither within d.
function brute(P, d, ply) {
  if (P.winner !== NONE) return P.winner === DRAW ? 0 : (P.winner === P.turn ? 1000 - ply : ply - 1000);
  const ml = buf[ply], n = E.gen(P, P.turn, ml);
  if (!n) return ply - 1000;                                   // no legal move loses, there and then
  if (d === 0) return 0;
  let best = -Infinity;
  for (let i = 0; i < n; i++) {
    E.make(P, ml[i]);
    const v = -brute(P, d - 1, ply + 1);
    E.unmake(P);
    if (v > best) best = v;
  }
  return best;
}
const name = sq => 'abcdefg'[sq % 7] + (7 - ((sq / 7) | 0));

function randomSpec() {
  const shrink = rand() < 0.6 ? 2 : 1, free = [];
  for (let sq = 0; sq < 49; sq++) if (E.RING[sq] >= shrink) free.push(sq);
  for (let i = free.length - 1; i > 0; i--) { const j = (rand() * (i + 1)) | 0; [free[i], free[j]] = [free[j], free[i]]; }
  const pieces = {};
  pieces[name(free.pop())] = 'SC'; pieces[name(free.pop())] = 'MC';
  const extra = shrink === 2 ? 1 + ((rand() * 4) | 0) : 2 + ((rand() * 4) | 0);
  for (let i = 0; i < extra; i++) pieces[name(free.pop())] = 'SM'[i % 2] + 'RXLS'[(rand() * 4) | 0];
  const spec = { pieces, shrink, quiet: (rand() * (shrink === 2 ? 38 : 18)) | 0 };
  if (rand() < 0.3) spec.turn = 1;
  return spec;
}

let positions = 0, moves = 0, wins = 0, losses = 0, fails = 0;
for (let t = 0; positions < N && t < N * 20; t++) {
  const spec = randomSpec(), P = E.custom(spec);
  if (P.winner !== NONE) continue;
  const D = (spec.shrink === 2 ? 5 : 4) + deeper;
  const root = E.legalMoves(P);
  if (!root.length) continue;
  const eng = E.think(P, { depth: D, exact: true, all: true });
  const byMove = new Map(eng.list.map(x => [x.m, x.v]));
  positions++;
  for (const m of root) {
    const v = byMove.get(m.m);
    const ew = v > MATE - 200 ? MATE - v : 0, el = v < 200 - MATE ? MATE + v : 0;   // the engine's claim: k, or 0
    // brute force, looking as far as the engine's claim reaches if that is past the nominal depth
    const reach = Math.max(D, ew, el);
    if (reach > D + 2) continue;                               // too deep to play out here
    const Q = E.clone(P);
    E.make(Q, m.m);
    const b = -brute(Q, reach - 1, 1);                         // from the mover's side: 1000-k a win in k, k-1000 a loss in k
    const bw = b > 500 ? 1000 - b : 0, bl = b < -500 ? 1000 + b : 0;
    moves++;
    if (bw) wins++; else if (bl) losses++;
    let bad = '';
    // Within its depth the engine's count must be exact. Past it (found by following forcing lines further)
    // the result must still be real, but need not be the quickest.
    if (ew && !(bw > 0 && (ew <= D ? bw === ew : bw <= ew))) bad = `engine claims a win in ${ew}; brute force: ${bw ? 'win in ' + bw : bl ? 'loss in ' + bl : 'nothing forced'}`;
    else if (el && !(bl > 0 && (el <= D ? bl === el : bl <= el))) bad = `engine claims a loss in ${el}; brute force: ${bl ? 'loss in ' + bl : bw ? 'win in ' + bw : 'nothing forced'}`;
    else if (bw && bw < D && ew !== bw) bad = `brute force: win in ${bw}; engine missed it (score ${v})`;
    else if (bl && bl < D && el !== bl) bad = `brute force: loss in ${bl}; engine missed it (score ${v})`;
    if (bad) { fails++; if (fails <= 6) console.log(`MISMATCH ${JSON.stringify(spec)} move ${name(m.from)}-${name(m.to)}: ${bad}`); }
  }
}
console.log(`search: ${positions} positions, ${moves} first moves (${wins} forced wins, ${losses} forced losses), ${fails} mismatches`);
process.exit(fails ? 1 : 0);
