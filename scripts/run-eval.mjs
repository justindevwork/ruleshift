import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const projectRoot = resolve(import.meta.dirname, '..');
const vitestBin = join(projectRoot, 'node_modules', '.bin', 'vitest');
const jsonReportPath = join(tmpdir(), `ruleshift-eval-${process.pid}.json`);

const result = spawnSync(
  vitestBin,
  [
    'run',
    'tests/eval.matrix.test.ts',
    '--reporter=verbose',
    '--reporter=json',
    `--outputFile.json=${jsonReportPath}`,
  ],
  {
    cwd: projectRoot,
    stdio: 'inherit',
    shell: false,
  },
);

let passed = 0;
let failed = 0;
let todos = 0;

if (existsSync(jsonReportPath)) {
  try {
    const raw = readFileSync(jsonReportPath, 'utf8');
    const parsed = JSON.parse(raw);
    for (const suite of parsed.testResults ?? []) {
      for (const assertion of suite.assertionResults ?? []) {
        if (assertion.status === 'passed') passed += 1;
        else if (assertion.status === 'failed') failed += 1;
        else if (assertion.status === 'todo' || assertion.status === 'pending') todos += 1;
      }
    }
  } finally {
    try {
      unlinkSync(jsonReportPath);
    } catch {
      // ignore temp cleanup errors
    }
  }
}

const total = passed + failed;
const ok = result.status === 0 && failed === 0 && todos === 0 && total === 8;

console.log('');
if (todos > 0) {
  console.log(`Remaining todo stubs: ${todos}`);
}
console.log(`STATUS: ${ok ? 'PASS' : 'FAIL'} | Failed: ${failed} | Total: ${total}`);
process.exit(ok ? 0 : 1);
