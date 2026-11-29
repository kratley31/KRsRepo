# Brink: working notes

The game is one file, `brink/index.html`. It is the only copy of the code: edit it directly.
This folder holds the tests and these notes. GitHub Pages does not publish folders that start
with an underscore, so nothing here appears on the live site.

## Running the tests

    node run_all.js            # everything (the browser tests need Playwright with Chromium)
    node run_all.js --quick    # engine and rules only, a few seconds

- `engine_test.js`: random games checking that the engine's bookkeeping stays consistent.
- `rules_test.js`: hand-built positions, one per rule.
- `ui_test.js`: plays whole games in a headless browser by clicking, plus feature checks.
- `puzzles_test.js`: proves every shipped puzzle has one answer and that it works.
- `soak_test.js [games] [pvp|ai-sun|ai-moon] [desktop|phone]`: slower and not part of run_all.
  Plays whole games through the page by pressing Hint and making the hinted move (against
  itself, or against the computer on Hard), and after every turn compares what is on screen
  with the engine's own replay. It found the bug where the Throne's waking
  pulse swallowed presses on the squares around it. Run it after changing anything that
  animates or overlays the board.
- `a11y_test.js`: home-made accessibility checks, part of run_all: every visible control has a
  name, and all text meets the usual contrast minimum against what is behind it, in light and
  dark mode and in each mode of the page. (Lighthouse could not be run where this was built.)
- `search_test.js [positions] [seed] [extra depth]`: the engine's exact search against plain
  brute force on small made-up positions. Everything the engine claims (forced win or loss in
  k turns) must be true, and everything brute force finds within one turn less than the depth
  must be found. 6,400 positions (55,000 first moves, 24,700 of them forced results) agreed.
  One thing it showed: at the very last turn of its depth the engine can miss a player being
  left with no legal move; it sees it a turn later, which is why the page and the puzzle
  maker always search a turn or two deeper than they need.
- `monkey_test.js [seed] [steps] [desktop|phone]`: presses squares, buttons, menus and keys at
  random and checks what must always hold (no page errors, one piece a square, a new game still
  plays afterwards). Ten seeds of 500 steps were clean.
- `match.js`: computer-vs-computer matches for balance and for trying rule changes.
- `make_puzzles.js`: finds new puzzles (see the log below).

## The rules as shipped, and why

- No captures. Moving into an occupied square shoves the whole line one square. A piece can
  shove a line only if the line's total weight is no more than its own.
- Brace: a piece that has just shoved cannot be shoved on the next turn.
  Why: without it, two pieces shove each other back and forth forever. Matched computer
  players drew 23 of 40 games before this rule and 1 of 410 after.
- The edge crumbles after 20 turns with nothing falling: 7x7 -> 5x5 -> 3x3. A fall restarts the count.
- The Throne sleeps until the first collapse. Then a Crown that stays on it through two enemy
  turns wins. Why asleep: with the Throne awake from the start, a Crown rush decided games
  early and the first player won 76 of 117 decisive games. Asleep: 220 of 409.
- A player with no legal move loses. On the 3x3 board, 40 turns with nothing falling is a draw.

Things tried and dropped:
- A fourth collapse leaving only the Throne: whoever moved last before it won 23 of 24.
- "No repeating a position" instead of the brace: also ended the draws, but it is invisible
  until it blocks a move, which is confusing. The brace is visible on the board.
- One-turn Throne hold on the 3x3 board: no better than two turns once the brace existed.
- Shoving your own piece off not restarting the crumble count (rule option `ownFallResets:
  false`): games got a quarter shorter (58 turns against 77) but the first player won 171 of
  296 decisive games, so it stays as it is. Computers do sacrifice a Scout to buy time about
  once a game; that is part of the game.
- A quick game starting on the 5x5 board with a smaller army (several arrangements). With the
  usual 20-turn count games were no shorter (52 to 79 turns against 77) and draws rose to
  between 5% and 20%. With a 12-turn count they were shorter (34 to 53 turns) but the first
  player won 59% to 70%. Nothing balanced turned up, so there is no quick mode.
- A shuffled back row (as in Chess960): the first player won 261 of 392 decisive games. Most
  shuffles put a Ram on an open column or a Rider on a long diagonal, and the first move
  shoves a piece straight off. The standard row avoids both, which leaves almost nothing to
  shuffle.

## Balance numbers (final rules, matched computer players)

910 games in all: Sun 482, Moon 423, draws 5. So moving first is worth about 53 wins in 100.
Each difficulty level beats the one below it about 57 of 60. Expert at its real setting
(1.2 seconds a move) beat Hard 20 of 20.

## Difficulty levels

LADDER in index.html has twelve rungs (turns looked ahead, and how far from the best move the
computer may stray). In 80-game matches each rung beat the one below between 66% and 85% of the
time. Easy, Normal, Hard and Expert are rungs 2, 6, 9 and 12. Auto, the default for new players,
starts at rung 2 and moves up one after a win and down one after a loss.
Expert thinks for 1.2 seconds (usually 8 to 11 turns ahead).

## Not tested

Only Chromium is installed where this was built, so Safari and Firefox are untested. The page
leans on fairly recent CSS (separate translate/scale/rotate properties, aspect-ratio, dvh with a
vh fallback, color-mix with a plain fallback). No person has played it either: difficulty and
lesson wording are judged by the computer and by reading, not by watching players.

## Log

- Engine rebuilt (typed arrays, take-back, hashing, iterative deepening). Rules above settled.
- Interface rebuilt: status above the board on phones, warnings, hint, shove preview, saved
  games, sound, keyboard play, movement diagrams.
- Tests and notes moved into the repo.
- Moves that lose at once get a "!" badge and need a second press (the first explains why).
  Pressing an enemy piece shows, in grey, where it could go. Both are part of the warnings setting.
- Eleven interactive lessons on the real board (LESSONS in index.html). Each step has a `want`
  test and a `sol` move; ui_test.js plays every lesson through its `sol` moves. The game in
  progress is set aside while lessons run and comes back on exit.
- Looking back: press a move in the log (or "Look back over the game" at the end) to see earlier
  positions; Start / Back / Forward / Done, or the arrow keys. render() draws hist[reviewAt]
  and puts the live position straight back, so the game itself is never touched.
- Puzzles: 32 positions where exactly one first move forces a win in two or three moves.
  18 come from computer games: `make_puzzles.js <seed> <games>` finds and proves them (slow:
  four processes took about 40 minutes to find 86). 14 are made up: `make_puzzles.js compose
  <seed> <tries>` drops a few pieces at random on the 5x5 or 3x3 board and keeps the roughly
  4% that pass the same proof; these supply the 3x3 board and Rider, Leaper and Scout keys.
  `make_puzzles.js pick files...` chooses a varied set and writes it into index.html between
  the PUZZLES markers; `puzzles_test.js` re-proves each one. Most raw finds are "step the
  Crown onto the Throne", so the picker caps those.
- After-game coach: "Find my biggest slip" compares each of the player's moves with the best
  move at equal depth (5 turns) and opens the worst one in look-back with the better move
  outlined. Only for games against the computer.
- Share links: "Copy a link to this game" in the move log puts the moves in the address
  (#g=..., two characters a move). Opening one shows that game in look-back; save() does
  nothing while it is open, and Done reloads the visitor's own game from storage.
- Auto difficulty (see "Difficulty levels").
- Home-screen install (manifest.webmanifest and icon-*.png next to index.html; no service worker).
- Drag to move with a mouse or pen; touch stays tap-to-move so swipes still scroll.
- The view closes in as the board shrinks (ZOOM: 1, 1.25, 1.7), so squares stay big enough to tap.
- Hints give a plain reason when one stands out (hintWhy).
- Watch mode: the computer plays both sides (on Auto it uses the Hard rung).
- A piece in danger is marked with a red triangle; it used to be a red ring, which looked like
  a shove target.
- A Crown holding the Throne shows its progress as pips on the square, and a reply that leaves
  the player something urgent plays a soft warning sound.
- Goals: twelve things to aim for (GOALS), ticked off in their own panel and remembered.
- Test note: a script injected before the page loads sees empty storage on a reload here, so
  tests that reload must seed storage from the page itself (evaluate, then reload).
- og-image.png is the link preview, with the same tags as the other pages on the site. To remake
  it: `node make_og.js`, then shrink the result to 1200x630 (for example with Pillow:
  `Image.open(f).convert('RGB').resize((1200, 630), Image.LANCZOS).save(f, optimize=True)`).

## Backlog

The big pieces are done. What is left, most useful first:

1. Widen a11y_test.js: the end-of-game state, phone size, the goals panel.
2. A tidy-up pass over index.html (about 2,250 lines now): unused CSS, comments that have
   drifted, anything a later reader would trip on. Behaviour must not change; run everything.
3. More puzzles with Scout, Leaper and Rider keys (the made-up kind find these; see the log).
4. A last lesson on sacrificing a Scout to restart the crumble count, if it can be said simply.

Needs the site owner's say-so:
- A link to the game from the site's home page (and a line on accessibility.html if wanted).
- Offline play. It needs a service worker, which cannot be tested from a file and was left out.

Cannot be done where this was built:
- Watching real people play: difficulty levels, lesson wording and whether Easy is easy enough.
- Safari and Firefox.

When 1 to 4 are done, stop the scheduled task: after that it would only be churn.

## Speed

On the build machine the computer's moves took: Hard 9 ms typically (43 ms at worst), the rung
below Expert 61 ms (525 ms at worst), a hint 22 ms (134 ms). A slow phone is perhaps five to
eight times slower, and the thinking runs off the main thread, so nothing needed changing.
