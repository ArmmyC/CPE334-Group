import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const script = path.resolve(__dirname, '../../infra/measure-response-time.sh');

// The script prints the 95th percentile (nearest rank) of the numbers it reads on stdin.
function p95Of(values: number[]): string {
  const run = spawnSync('bash', [script, '--p95-of'], {
    input: values.join('\n') + '\n',
    encoding: 'utf8',
  });
  expect(run.status).toBe(0);
  return run.stdout.trim();
}

const oneToFifty = Array.from({ length: 50 }, (_, i) => i + 1);

describe('TEST-SR08-01 the 95th percentile of the response times (AC-SR08-03, NFR-14)', () => {
  it('takes the 48th smallest of 50 values (nearest rank)', () => {
    expect(p95Of(oneToFifty)).toBe('48');
  });

  it('gives the same answer for unsorted input', () => {
    expect(p95Of([...oneToFifty].reverse())).toBe('48');
  });

  it('gives that value for a single value', () => {
    expect(p95Of([0.73])).toBe('0.73');
  });

  it('takes the 19th of 20 and the 2nd of 2 values (rank rounds up)', () => {
    expect(p95Of(Array.from({ length: 20 }, (_, i) => i + 1))).toBe('19');
    expect(p95Of([0.4, 0.2])).toBe('0.4');
  });

  it('compares real decimals, not text, so 0.9 is below 1.2', () => {
    expect(p95Of([1.2, 0.9, 0.95])).toBe('1.2');
  });
});
