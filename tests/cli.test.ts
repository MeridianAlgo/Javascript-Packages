import { describe, it, expect, beforeAll } from '@jest/globals';
import { execFileSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

const ROOT = path.resolve(__dirname, '..');
const CLI = path.join(ROOT, 'src', 'cli', 'index.ts');

function run(args: string[]): { stdout: string; code: number; stderr: string } {
  try {
    const stdout = execFileSync(process.execPath, ['-r', 'ts-node/register/transpile-only', CLI, ...args], {
      cwd: ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { stdout, code: 0, stderr: '' };
  } catch (err) {
    const e = err as { stdout?: string; stderr?: string; status?: number };
    return { stdout: e.stdout ?? '', stderr: e.stderr ?? '', code: e.status ?? 1 };
  }
}

describe('meridianalgo CLI', () => {
  let dir: string;
  let prices: string;
  let bench: string;

  beforeAll(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ma-cli-'));
    prices = path.join(dir, 'prices.csv');
    bench = path.join(dir, 'bench.csv');
    const rows = ['date,close'];
    const brows = ['date,close'];
    let p = 100;
    let b = 100;
    const start = Date.UTC(2024, 0, 1);
    for (let i = 0; i < 90; i++) {
      const d = new Date(start + i * 86_400_000).toISOString().slice(0, 10);
      const m = Math.sin(i / 5) * 0.01;
      p *= 1 + m + 0.001;
      b *= 1 + m * 0.8;
      rows.push(`${d},${p.toFixed(4)}`);
      brows.push(`${d},${b.toFixed(4)}`);
    }
    fs.writeFileSync(prices, rows.join('\n'));
    fs.writeFileSync(bench, brows.join('\n'));
  });

  it('prints the version from package.json', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
    expect(run(['--version']).stdout.trim()).toBe(pkg.version);
  }, 30000);

  it('prints a text report for a price CSV', () => {
    const out = run(['report', prices]);
    expect(out.code).toBe(0);
    expect(out.stdout).toContain('Total return');
    expect(out.stdout).toContain('Monthly returns (%)');
  }, 30000);

  it('prints JSON with benchmark statistics', () => {
    const out = run(['report', prices, '--benchmark', bench, '--json', '--rf', '0.02']);
    expect(out.code).toBe(0);
    const report = JSON.parse(out.stdout);
    expect(report.periods).toBe(89);
    expect(report.periodsPerYear).toBe(365);
    expect(report.benchmark.beta).toBeGreaterThan(0.5);
  }, 30000);

  it('fails cleanly on a missing file', () => {
    const out = run(['report', path.join(dir, 'nope.csv')]);
    expect(out.code).toBe(1);
    expect(out.stderr).toContain('Report failed');
  }, 30000);
});
