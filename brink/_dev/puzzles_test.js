// Checks every puzzle in the page with the engine: exactly one first move wins in time, the stored reply is
// legal, and the line the page would accept really ends in a win within the promised number of moves.
const { scripts, loadEngine } = require('./load.js');
const E = loadEngine()();
const app = scripts()[1];
const PUZZLES = new Function(app.slice(app.indexOf('/*PUZZLES-START*/'), app.indexOf('/*PUZZLES-END*/')) + '\nreturn PUZZLES;')();
const dist = v => v > E.MATE - 200 ? E.MATE - v : Infinity;
let pass = 0, fail = 0;
const ok = (c, name) => { if (c) pass++; else { fail++; console.log('FAIL:', name); } };
const find = (P, a, b) => E.legalMoves(P).find(m => m.from === E.sqOf(a) && m.to === E.sqOf(b));
// The same test the page applies to the player's later moves.
function won(Q, left) {
  if (Q.winner === E.SUN) return true;
  if (Q.winner !== E.NONE || left <= 0) return false;
  const r = E.think(Q, { depth: left + 1, exact: true });
  return r.best < 200 - E.MATE && E.MATE + r.best <= left;
}
PUZZLES.forEach((z, i) => {
  const tag = `puzzle ${i + 1} (win in ${z.n})`;
  let P = E.custom(z.setup), left = z.n * 2;
  ok(P.turn === E.SUN && P.winner === E.NONE, `${tag}: Sun to move`);
  const key = find(P, z.sol[0], z.sol[1]);
  ok(!!key, `${tag}: the answer is a legal move`);
  if (!key) return;
  const a = E.think(P, { depth: left + 1, exact: true, all: true });
  const winners = a.list.filter(x => dist(x.v) <= left);
  ok(winners.length === 1 && winners[0].m === key.m, `${tag}: exactly one first move wins in time (found ${winners.length})`);
  ok(dist(Math.max(...a.list.map(x => x.v))) >= left - 1, `${tag}: it cannot be done a move sooner`);
  P = E.play(P, key.m); left--;
  const rep = find(P, z.reply[0], z.reply[1]);
  ok(!!rep, `${tag}: the stored reply is legal`);
  if (!rep) return;
  P = E.play(P, rep.m); left--;
  let guard = 0;
  while (P.winner === E.NONE && left > 0 && guard++ < 6) {
    const mv = E.think(P, { depth: left + 1, exact: true }).move, Q = E.play(P, mv);
    ok(won(Q, left - 1), `${tag}: the page accepts the right follow-up`);
    P = Q; left--;
    if (P.winner !== E.NONE) break;
    P = E.play(P, E.think(P, { depth: left + 1, exact: true }).move); left--;
  }
  ok(P.winner === E.SUN, `${tag}: the line ends in a win for Sun`);
});
ok(PUZZLES.length >= 10, `there are at least ten puzzles (${PUZZLES.length})`);
console.log(`puzzles: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
