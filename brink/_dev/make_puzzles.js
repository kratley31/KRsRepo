// Finds puzzle positions in computer-vs-computer games: one move, and only one, forces a win in two or
// three of the player's moves. Every position is turned so that the player is Sun and moves up the board.
// Usage: node make_puzzles.js <seed> <games> > out.jsonl     (run several seeds side by side; it is slow)
//        node make_puzzles.js compose <seed> <tries> > out.jsonl  (made-up sparse positions, same proof)
//        node make_puzzles.js pick out1.jsonl out2.jsonl ...  (choose a varied set and write it into index.html)
const fs = require('fs');
const { loadEngine, rng } = require('./load.js');
const E = loadEngine()();
const { MATE, NONE, SUN, MOON } = E;
const dist = v => v > MATE - 200 ? MATE - v : Infinity;      // turns until the win lands, for a search score
const name = sq => 'abcdefg'[sq % 7] + (7 - ((sq / 7) | 0));

// Turn the board half a circle and swap the sides, so that the side to move becomes Sun.
function asSun(P) {
  if (P.turn === SUN) return P;
  const Q = E.clone(P);
  for (let sq = 0; sq < 49; sq++) {
    const c = P.b[48 - sq];
    Q.b[sq] = c ? E.codeOf(1 - E.SIDE_OF[c], E.TYPE_OF[c]) : 0;
    Q.ids[sq] = P.ids[48 - sq];
  }
  Q.turn = SUN; Q.h0 = P.h1; Q.h1 = P.h0; Q.braced = P.braced >= 0 ? 48 - P.braced : -1;
  E.rehash(Q);
  return Q;
}
function toSpec(P) {
  const pieces = {};
  for (let sq = 0; sq < 49; sq++) if (P.b[sq]) pieces[name(sq)] = 'SM'[E.SIDE_OF[P.b[sq]]] + 'CRXLS'[E.TYPE_OF[P.b[sq]]];
  const spec = { pieces };
  if (P.shrink) spec.shrink = P.shrink;
  if (P.quiet) spec.quiet = P.quiet;
  if (P.h0) spec.h0 = P.h0;
  if (P.h1) spec.h1 = P.h1;
  if (P.braced >= 0 && P.b[P.braced]) spec.braced = name(P.braced);
  return spec;
}

// Is this a puzzle with exactly `n` player moves? Returns the key move or null.
function judge(P, n) {
  const D = n * 2;                                           // the win must land within D turns
  const a = E.think(P, { depth: D + 2, exact: true, all: true });
  const list = a.list.slice().sort((x, y) => y.v - x.v);
  const best = dist(list[0].v);
  if (best > D || best < D - 1) return null;                 // exactly n moves: not quicker, not slower
  if (list[1] && dist(list[1].v) <= D + 2) return null;      // no second way that is nearly as fast
  return { m: list[0].m, turns: best, others: list.length - 1 };
}
// Play the key line out against the best defence, the way the page will, to be sure it really works.
function plays(P0, n) {
  let P = P0, left = n * 2;
  const line = [];
  for (;;) {
    const a = E.think(P, { depth: left + 1, exact: true, all: true });
    const top = a.list.slice().sort((x, y) => y.v - x.v)[0];
    if (dist(top.v) > left) return null;
    line.push(name(top.m & 63) + name((top.m >> 6) & 63));
    P = E.play(P, top.m); left--;
    if (P.winner === SUN) return line;
    if (P.winner !== NONE) return null;
    const r = E.think(P, { depth: Math.max(1, left), exact: true });
    line.push(name(r.move & 63) + name((r.move >> 6) & 63));
    P = E.play(P, r.move); left--;
    if (P.winner === SUN) return line;
    if (P.winner !== NONE || left <= 0) return null;
  }
}

if (process.argv[2] === 'pick') {
  const all = [];
  for (const f of process.argv.slice(3)) for (const l of fs.readFileSync(f, 'utf8').split('\n')) if (l.trim()) all.push(JSON.parse(l));
  const seen = new Set(), uniq = all.filter(p => { const k = JSON.stringify(p.spec.pieces); if (seen.has(k)) return false; seen.add(k); return true; });
  // Easier first: fewer moves, then fewer pieces to take in, then a key move that knocks something off,
  // then a shove, then a quiet move.
  const count = p => Object.keys(p.spec.pieces).length;
  const score = p => p.n * 100 + count(p) * 3 + (p.kind === 'fall' ? 0 : p.kind === 'shove' ? 10 : 20);
  // Keep the set varied. Most positions the computer finds are "step your Crown onto the Throne", so those
  // are capped hard, and every kind of key move (which piece, and whether it is about the Throne) gets a share.
  const from = p => p.line[0].slice(0, 2), to = p => p.line[0].slice(2);
  const kind = p => p.n + p.spec.pieces[from(p)][1] + (to(p) === 'd4' ? 'T' : '') + (p.turns % 2 ? 'c' : 't');
  const cap = k => k === '2CTt' ? 4 : k[1] === 'C' ? 2 : 3;
  uniq.sort((a, b) => score(a) - score(b));
  const out = [];
  // From real games: a varied 18.
  const want = { 2: 10, 3: 8 }, got = { 2: 0, 3: 0 }, perKind = {};
  for (const p of uniq.filter(p => !p.made)) {
    const k = kind(p);
    if (got[p.n] >= want[p.n] || (perKind[k] || 0) >= cap(k) || count(p) > 20) continue;
    perKind[k] = (perKind[k] || 0) + 1; got[p.n]++; out.push(p);
  }
  // From made-up positions: mostly what real games lack. One of each Crown idea per board, two of each other.
  const perMade = {}; let crowns = 0, made = 0;
  for (const p of uniq.filter(p => p.made)) {
    const piece = p.spec.pieces[from(p)][1], k = (p.spec.shrink || 0) + kind(p);
    if (made >= 14 || (perMade[k] || 0) >= (piece === 'C' ? 1 : 2) || (piece === 'C' && crowns >= 4) || count(p) < 4) continue;
    perMade[k] = (perMade[k] || 0) + 1; made++; if (piece === 'C') crowns++;
    out.push(p);
  }
  out.sort((a, b) => score(a) - score(b));
  console.error(`candidates: ${uniq.length}; picked ${out.length}: ${out.filter(p => p.n === 2).length} in two moves, ${out.filter(p => p.n === 3).length} in three; ${made} of them made up`);
  // n: the player's moves; sol: the one first move that works; reply: the best defence to it.
  const q = x => JSON.stringify(x).replace(/"(\w+)":/g, '$1:').replace(/"/g, "'");
  let js = 'const PUZZLES = [\n';
  for (const p of out) js += `  { n: ${p.n}, sol: ${q(p.line[0].match(/../g))}, reply: ${q(p.line[1].match(/../g))}, setup: ${q(p.spec)} },\n`;
  js += '];';
  // Put the set into the page, between its two markers.
  const { PAGE } = require('./load.js');
  const html = fs.readFileSync(PAGE, 'utf8'), i = html.indexOf('/*PUZZLES-START*/'), j = html.indexOf('/*PUZZLES-END*/');
  if (i < 0 || j < 0) throw new Error('puzzle markers not found in index.html');
  fs.writeFileSync(PAGE, html.slice(0, i) + '/*PUZZLES-START*/\n' + js + '\n' + html.slice(j));
  console.error('written into index.html');
  return;
}

// Made-up positions: a few pieces dropped at random on the 5x5 or 3x3 board. Most are rubbish; the same
// proof as above keeps the handful that happen to be puzzles. These add what real games rarely give:
// the 3x3 board, and Scouts, Leapers and Riders making the key move.
if (process.argv[2] === 'compose') {
  const rand = rng((+process.argv[3] || 1) * 7919), tries = +process.argv[4] || 1000;
  // PIECES=XLSXLSR (for example) changes the mix of extra pieces: letters that repeat come up more often.
  const names = 'RXLS', most = [2, 2, 2, 3], mix = process.env.PIECES || 'RXLS';
  for (let t = 0; t < tries; t++) {
    const shrink = rand() < 0.45 ? 2 : 1, free = [];
    for (let sq = 0; sq < 49; sq++) if (E.RING[sq] >= shrink) free.push(sq);
    for (let i = free.length - 1; i > 0; i--) { const j = (rand() * (i + 1)) | 0; [free[i], free[j]] = [free[j], free[i]]; }
    const pieces = {}, used = [[0, 0, 0, 0], [0, 0, 0, 0]];
    pieces[name(free.pop())] = 'SC'; pieces[name(free.pop())] = 'MC';
    const extra = shrink === 2 ? 2 + ((rand() * 3) | 0) : 3 + ((rand() * 6) | 0);
    for (let i = 0; i < extra; i++) {
      const side = i % 2, ty = names.indexOf(mix[(rand() * mix.length) | 0]);
      if (used[side][ty] >= most[ty]) continue;
      used[side][ty]++; pieces[name(free.pop())] = 'SM'[side] + names[ty];
    }
    const spec = { pieces, shrink };
    if (shrink === 1) spec.quiet = (rand() * 14) | 0;
    const P = E.custom(spec);
    if (E.inCheck(P)) continue;                               // Sun should not start with its own Crown hanging
    for (const n of [2, 3]) {
      const j = judge(P, n);
      if (!j) continue;
      const line = plays(P, n);
      if (!line) continue;
      const d0 = E.describe(P, j.m);
      console.log(JSON.stringify({ n, spec: toSpec(P), line, turns: j.turns, others: j.others, kind: d0.fallSq >= 0 ? 'fall' : d0.shove ? 'shove' : 'quiet', made: true }));
      break;
    }
  }
  return;
}

const seed = +process.argv[2] || 1, games = +process.argv[3] || 50;
const rand = rng(seed * 104729);
const done = new Set();
for (let g = 0; g < games; g++) {
  let P = E.initial();
  while (P.winner === NONE && P.ply < 400) {
    // A quick look first; the slow proof only when a forced win is in sight.
    if (P.ply > 12) {
      const quick = E.think(P, { depth: 5, margin: 0, random: rand });
      const d = dist(quick.best);
      if (d >= 3 && d <= 6) {
        const S = asSun(P), key = S.k1 + ':' + S.k2;
        if (!done.has(key)) {
          done.add(key);
          for (const n of [2, 3]) {
            const j = judge(S, n);
            if (!j) continue;
            const line = plays(S, n);
            if (!line) continue;
            const d0 = E.describe(S, j.m);
            console.log(JSON.stringify({ n, spec: toSpec(S), line, turns: j.turns, others: j.others, kind: d0.fallSq >= 0 ? 'fall' : d0.shove ? 'shove' : 'quiet' }));
            break;
          }
        }
      }
    }
    const lvl = (g + P.turn) % 2 ? { depth: 3, margin: 60 } : { depth: 2, margin: 90 };       // uneven players make more tactics
    P = E.play(P, E.think(P, Object.assign({ random: rand }, lvl)).move);
  }
}
