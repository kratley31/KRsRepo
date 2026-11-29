// Hand-built positions that check each rule against the engine.
const E = require('./load.js').loadEngine()();
const { SUN, MOON, CROWN, RAM, RIDER, LEAPER, SCOUT, NONE, DRAW, R } = E;
const sq = s => 'abcdefg'.indexOf(s[0]) + (7 - +s[1]) * 7;
const T = { C: CROWN, R: RAM, X: RIDER, L: LEAPER, S: SCOUT };
// setup('sun to move', { c1: 'SC', ... })  piece = side letter (S/M) + type letter (C,R,X,L,S)
function setup(turn, pieces, extra) {
  const P = E.initial(); P.b.fill(0); P.ids.fill(-1);
  let id = 0;
  for (const [k, v] of Object.entries(pieces)) { P.b[sq(k)] = E.codeOf(v[0] === 'S' ? SUN : MOON, T[v[1]]); P.ids[sq(k)] = id++; }
  P.turn = turn; Object.assign(P, extra || {}); E.rehash(P);
  return P;
}
const find = (P, from, to) => E.legalMoves(P).find(m => m.from === sq(from) && m.to === sq(to));
const at = (P, s) => { const c = P.b[sq(s)]; return c ? 'SM'[E.SIDE_OF[c]] + 'CRXLS'[E.TYPE_OF[c]] : '--'; };
let pass = 0, fail = 0;
function ok(cond, name) { if (cond) pass++; else { fail++; console.log('FAIL:', name); } }
const far = { a7: 'MC' };   // a harmless enemy Crown out of the way (tests need both Crowns to avoid oddities)

// --- weight ---
{
  let P = setup(SUN, { d1: 'SC', c3: 'SS', c4: 'MX', g7: 'MC' });
  ok(!find(P, 'c3', 'c4'), 'Scout (1) cannot shove a Rider (2)');
  P = setup(SUN, { d1: 'SC', c3: 'SS', c4: 'MS', g7: 'MC' });
  ok(!!find(P, 'c3', 'c4'), 'Scout can shove a Scout');
  P = setup(SUN, { d1: 'SC', c3: 'SS', c4: 'MS', c5: 'ML', g7: 'MC' });
  ok(!find(P, 'c3', 'c4'), 'Scout cannot shove two weight-1 pieces');
  P = setup(SUN, { c3: 'SC', c4: 'MS', c5: 'ML', g7: 'MC' });
  ok(!!find(P, 'c3', 'c4'), 'Crown (2) shoves Scout + Leaper (2)');
  P = setup(SUN, { c3: 'SC', c4: 'MS', c5: 'ML', c6: 'MS', g7: 'MC' });
  ok(!find(P, 'c3', 'c4'), 'Crown cannot shove three weight-1 pieces');
  P = setup(SUN, { d1: 'SC', c1: 'SR', c4: 'MC', c5: 'MS' });
  ok(!!find(P, 'c1', 'c4'), 'Ram (3) shoves Crown + Scout (3)');
  let Q = E.play(P, find(P, 'c1', 'c4').m);
  ok(at(Q, 'c4') === 'SR' && at(Q, 'c5') === 'MC' && at(Q, 'c6') === 'MS' && at(Q, 'c1') === '--', 'the line slides one square and the Ram takes the first square');
  P = setup(SUN, { d1: 'SC', c1: 'SR', c4: 'MC', c5: 'MX' });
  ok(!find(P, 'c1', 'c4'), 'Ram cannot shove Crown + Rider (4)');
  ok(!!find(P, 'c1', 'c3') && !find(P, 'c1', 'c5'), 'a slider stops in front of the first piece it meets');
  P = setup(SUN, { d1: 'SC', c1: 'SR', c3: 'SS', c4: 'MS', g7: 'MC' });
  ok(!!find(P, 'c1', 'c3'), 'your own pieces can be shoved, and count toward the weight');
  P = setup(SUN, { d1: 'SC', c1: 'SR', c3: 'SS', c4: 'SX', c5: 'MS', g7: 'MC' });
  ok(!find(P, 'c1', 'c3'), 'own pieces make the line too heavy (1+2+1 > 3)');
}
// --- falling ---
{
  let P = setup(SUN, { d1: 'SC', c5: 'SR', c7: 'MS', g7: 'MC' });
  let m = find(P, 'c5', 'c7');
  ok(m && m.fallSq === sq('c7'), 'shoving a piece on the edge outward makes it fall');
  let Q = E.play(P, m.m);
  ok(at(Q, 'c7') === 'SR' && Q.last.fallen && Q.quiet === 0 && Q.winner === NONE, 'the fallen piece is gone, the clock restarts');
  P = setup(SUN, { d1: 'SC', c5: 'SR', c7: 'MC' });
  Q = E.play(P, find(P, 'c5', 'c7').m);
  ok(Q.winner === SUN && Q.reason === R.CROWN, 'shoving the enemy Crown off wins');
  P = setup(SUN, { c7: 'SC', c5: 'SR', g1: 'MC' });
  ok(!find(P, 'c5', 'c7'), 'you can never shove your own Crown off');
  P = setup(SUN, { d1: 'SC', c5: 'SR', c6: 'SS', c7: 'SL', g1: 'MC' });
  m = find(P, 'c5', 'c6');
  ok(m && m.fallSq === sq('c7') && m.pushed.length === 2, 'you may shove your own other pieces off');
}
{
  const P = setup(SUN, { d1: 'SC', e5: 'SX', g7: 'MS', a7: 'MC' });
  const m = E.legalMoves(P).find(x => x.from === sq('e5') && x.to === sq('g7'));
  ok(m && m.shove && m.fallSq === sq('g7'), 'Rider slides e5-f6-g7 and shoves the corner piece off diagonally');
}
// --- leaper ---
{
  let P = setup(SUN, { d1: 'SC', c3: 'SL', c4: 'MR', c5: 'MS', g7: 'MC' });
  let m = find(P, 'c3', 'c5');
  ok(m && m.shove, 'Leaper jumps over a piece and shoves the weight-1 piece it lands on');
  let Q = E.play(P, m.m);
  ok(at(Q, 'c5') === 'SL' && at(Q, 'c6') === 'MS' && at(Q, 'c4') === 'MR', 'the jumped piece is untouched');
  ok(!find(P, 'c3', 'c4'), 'Leaper cannot move one square');
  P = setup(SUN, { d1: 'SC', c3: 'SL', c5: 'MX', g7: 'MC' });
  ok(!find(P, 'c3', 'c5'), 'Leaper (1) cannot shove a Rider');
  ok(E.legalMoves(P).filter(x => x.from === sq('c3')).length === 7, 'Leaper has 8 jump squares, one blocked here');
}
// --- brace ---
{
  let P = setup(SUN, { d1: 'SC', c3: 'SX', d4: 'MX', g7: 'MC' });
  let Q = E.play(P, find(P, 'c3', 'd4').m);          // Sun Rider shoves Moon Rider to e5
  ok(at(Q, 'd4') === 'SX' && at(Q, 'e5') === 'MX' && Q.braced === sq('d4'), 'the shover is braced');
  ok(!find(Q, 'e5', 'd4'), 'a braced piece cannot be shoved back on the very next turn');
  let Q2 = E.play(Q, find(Q, 'g7', 'g6').m);          // Moon waits
  ok(Q2.braced === -1, 'a quiet move braces nothing');
  let Q3 = E.play(Q2, find(Q2, 'd1', 'd2').m);        // Sun waits
  ok(!!find(Q3, 'e5', 'd4'), 'the brace lasts one turn only');
  // braced piece inside a longer line also blocks the shove
  P = setup(SUN, { d1: 'SC', b4: 'SS', c4: 'MS', g7: 'MC', g4: 'MR' });
  Q = E.play(P, find(P, 'b4', 'c4').m);              // Sun Scout shoves Moon Scout to d4; Scout on c4 braced
  ok(!E.legalMoves(Q).some(x => x.shove && x.pushed.includes(sq('c4'))), 'no line containing the braced piece can be shoved');
}
// --- the crumbling edge ---
{
  let P = setup(SUN, { d2: 'SC', d6: 'MC', a1: 'SS', g7: 'MX', c3: 'SL' }, { quiet: 19 });
  let Q = E.play(P, find(P, 'd2', 'd3').m);
  ok(Q.shrink === 1 && at(Q, 'a1') === '--' && at(Q, 'g7') === '--' && Q.last.collapsed.length === 2 && Q.quiet === 0, 'after 20 quiet turns the outer ring collapses with everything on it');
  ok(Q.winner === NONE && at(Q, 'c3') === 'SL', 'pieces off the ring survive');
  ok(!E.legalMoves(Q).some(x => E.RING[x.to] < 1), 'collapsed squares are out of play');
  P = setup(SUN, { d1: 'SC', d6: 'MC', c3: 'SL' }, { quiet: 19 });
  Q = E.play(P, find(P, 'c3', 'c5').m);
  ok(Q.winner === MOON && Q.reason === R.CRUMBLE, 'a Crown on the crumbling ring loses');
  P = setup(SUN, { d1: 'SC', d7: 'MC', c3: 'SL' }, { quiet: 19 });
  Q = E.play(P, find(P, 'c3', 'c5').m);
  ok(Q.winner === DRAW && Q.reason === R.BOTH, 'both Crowns going down together is a draw');
  // on the smaller board, the new edge is an edge
  P = setup(SUN, { d2: 'SC', c3: 'SR', c6: 'MS', e4: 'MC' }, { shrink: 1 });
  let m = find(P, 'c3', 'c6');
  ok(m && m.fallSq === sq('c6'), 'on the 5x5 board, pieces fall off its edge');
  // a fall restarts the count
  P = setup(SUN, { d2: 'SC', c3: 'SR', c7: 'MS', e4: 'MC' }, { quiet: 19 });
  Q = E.play(P, find(P, 'c3', 'c7').m);
  ok(Q.shrink === 0 && Q.quiet === 0, 'a fall on the last turn resets the clock: no collapse');
  // final board: no more collapses, draw clock
  P = setup(SUN, { c3: 'SC', e5: 'MC', c5: 'SS' }, { shrink: 2, quiet: 39 });
  Q = E.play(P, find(P, 'c5', 'd5').m);
  ok(Q.winner === DRAW && Q.reason === R.CLOCK && Q.shrink === 2, '40 quiet turns on the final board is a draw');
}
// --- the Throne ---
{
  // asleep on the full board
  let P = setup(SUN, { d4: 'SC', a7: 'MC', a1: 'SS', g7: 'MS' });
  for (let i = 0; i < 6; i++) { const lm = E.legalMoves(P).find(x => !x.shove && E.TYPE_OF[P.b[x.from]] === SCOUT); P = E.play(P, lm.m); }
  ok(P.winner === NONE && P.h0 === 0, 'the Throne is asleep before the first collapse');
  // awake after it: hold through two enemy turns
  P = setup(MOON, { d4: 'SC', b6: 'MC', b2: 'SS', f6: 'MS' }, { shrink: 1 });
  const quietScout = Q => E.legalMoves(Q).find(x => !x.shove && E.TYPE_OF[Q.b[x.from]] === SCOUT);
  let Q = E.play(P, quietScout(P).m);     // Moon turn 1
  ok(Q.winner === NONE && Q.h0 === 1 && E.throne(Q).left === 1, 'one enemy turn survived');
  Q = E.play(Q, quietScout(Q).m);         // Sun
  ok(Q.winner === NONE, 'no win yet on your own move');
  ok(E.inCheck(Q), 'the enemy must act now');
  Q = E.play(Q, quietScout(Q).m);         // Moon turn 2
  ok(Q.winner === SUN && Q.reason === R.THRONE, 'holding the Throne through two enemy turns wins');
  // knocked off: count resets
  P = setup(MOON, { d4: 'SC', b6: 'MC', b4: 'MR', f2: 'SS' }, { shrink: 1, h0: 1 });
  Q = E.play(P, find(P, 'b4', 'd4').m);
  ok(at(Q, 'd4') === 'MR' && at(Q, 'e4') === 'SC' && Q.h0 === 0 && Q.winner === NONE, 'shoving the Crown off the Throne resets the count');
  // a Crown sitting there when the Throne wakes gets no head start
  P = setup(MOON, { d4: 'SC', c5: 'MC', b3: 'SS', e3: 'MS' }, { quiet: 19 });
  Q = E.play(P, find(P, 'e3', 'e2').m);   // Moon's move triggers the collapse
  ok(Q.shrink === 1 && Q.h0 === 0 && E.throne(Q).left === 2, 'the turn that wakes the Throne does not count toward holding it');
}
// --- stuck ---
{
  // 3x3 board. Sun has only a Crown in the corner c3; every way out is a line too heavy for it to shove.
  const P = setup(MOON, { c3: 'SC', c4: 'MR', d3: 'MR', d5: 'MS', e5: 'MX', e3: 'MC' }, { shrink: 2 });
  const Q = E.play(P, find(P, 'd5', 'd4').m);      // the Scout steps in front of the Rider: 1 + 2 > 2
  ok(Q.winner === MOON && Q.reason === R.STUCK, 'a player with no legal move loses');
}
// --- threats helper ---
{
  const P = setup(SUN, { d1: 'SC', a6: 'MR', a1: 'SX', g7: 'MC' });
  ok(E.dangers(P, SUN).includes(sq('a1')) && !E.dangers(P, SUN).includes(sq('d1')), 'dangers() finds the piece a Ram can shove off');
}
// --- moves that lose at once ---
{
  let P = setup(SUN, { d2: 'SC', d6: 'MR', g7: 'MC' });
  ok(E.fatal(P, find(P, 'd2', 'd1').m) === 'shove', 'stepping onto the edge in front of a Ram is flagged');
  ok(E.fatal(P, find(P, 'd2', 'c2').m) === '', 'a safe step is not flagged');
  P = setup(SUN, { c3: 'SC', d4: 'MC', b4: 'SR', f2: 'SS' }, { shrink: 1, h1: 1 });
  ok(E.fatal(P, find(P, 'f2', 'f3').m) === 'throne', 'ignoring a Crown about to win on the Throne is flagged');
  ok(E.fatal(P, find(P, 'b4', 'd4').m) === '', 'knocking it off is not');
  P = setup(SUN, { d1: 'SC', c3: 'SS', d6: 'MC' }, { quiet: 19 });
  ok(E.fatal(P, find(P, 'c3', 'c4').m) === 'crumble', 'leaving the Crown on the edge as it crumbles is flagged');
  ok(E.fatal(P, find(P, 'd1', 'd2').m) === '', 'stepping inward is not');
  P = setup(SUN, { d1: 'SC', c3: 'SS', d6: 'MC', e5: 'MS' }, { quiet: 18 });
  ok(E.fatal(P, find(P, 'c3', 'c4').m) === 'edge', 'one turn earlier it is flagged too: there will be no time left');
}
// --- looking at one piece's moves ---
{
  const P = setup(SUN, { d1: 'SC', c3: 'SX', d4: 'MX', g7: 'MC', a7: 'MR' });
  ok(E.movesOf(P, sq('c3')).length === E.legalMoves(P).filter(m => m.from === sq('c3')).length, 'movesOf matches the legal moves for your own piece');
  ok(E.movesOf(P, sq('a7')).some(m => m.to === sq('a1')) && E.movesOf(P, sq('a7')).every(m => m.from === sq('a7')), 'movesOf shows where an enemy piece could go');
  const Q = E.play(P, find(P, 'c3', 'd4').m);     // Sun Rider shoves; it is braced during Moon's turn
  ok(!E.movesOf(Q, sq('e5')).some(m => m.to === sq('d4')), 'on its own turn the enemy piece cannot shove the braced piece');
  ok(Q.braced === sq('d4') && E.movesOf(Q, sq('d4')).length > 0 && Q.braced === sq('d4'), 'looking at moves leaves the position untouched');
}
console.log(`rules: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
