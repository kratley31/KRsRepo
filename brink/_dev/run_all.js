// Runs every check. Usage: node run_all.js   (add --quick to skip the browser tests)
const { spawnSync } = require('child_process');
const quick = process.argv.includes('--quick');
let failed = 0;
for (const f of ['engine_test.js', 'rules_test.js', ...(quick ? [] : ['puzzles_test.js', 'ui_test.js', 'a11y_test.js'])]) {
  const r = spawnSync(process.execPath, [f], { cwd: __dirname, stdio: 'inherit' });
  if (r.status !== 0) failed++;
}
console.log(failed ? `\n${failed} test file(s) FAILED` : '\nall tests passed');
process.exit(failed ? 1 : 0);
