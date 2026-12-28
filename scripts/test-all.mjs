// P7 consolidated suite runner.
import { spawn } from 'node:child_process';
const tests = ['test-markdown', 'test-article', 'test-cursor-fx', 'test-db', 'test-admin', 'test-coords', 'test-storage', 'test-posts', 'test-ssg', 'test-security', 'smoke'];
let fail = 0;
for (const t of tests) {
  const code = await new Promise((res) => {
    const c = spawn(process.execPath, ['--preserve-symlinks', 'scripts/' + t + '.mjs'], { stdio: 'inherit' });
    c.on('exit', (c2) => res(c2));
  });
  console.log('== ' + t + ' exit=' + code);
  if (code !== 0) fail++;
}
console.log(fail === 0 ? 'ALL TESTS OK' : fail + ' TEST(S) FAILED');
process.exit(fail === 0 ? 0 : 1);