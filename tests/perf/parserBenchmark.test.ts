import { describe, expect, it } from 'vitest';
import { parseMesh } from '../../src/core/parser/parseMesh';

type BenchmarkCase = {
  name: string;
  vertexCount: number;
  indexed: boolean;
  targetMs: number;
};

function buildSource(vertexCount: number, indexed: boolean): string {
  const headerLines = ['!format vertex-ascii 1.0', '!attribute vertex3'];
  if (indexed) {
    headerLines.push('!faces triangles');
  } else {
    headerLines.push('!primitive triangles');
  }
  headerLines.push('!end_header');

  const rows: string[] = [];
  for (let i = 0; i < vertexCount; i += 1) {
    const x = ((i % 97) / 48) - 1;
    const y = ((i % 83) / 41) - 1;
    const z = ((i % 71) / 35) - 1;
    rows.push(`${x.toFixed(6)} ${y.toFixed(6)} ${z.toFixed(6)}`);
  }

  if (!indexed) {
    return `${headerLines.join('\n')}\n${rows.join('\n')}`;
  }

  const faceCount = Math.floor(vertexCount / 3);
  const faces: string[] = [];
  for (let i = 0; i < faceCount; i += 1) {
    const a = i * 3;
    faces.push(`${a} ${a + 1} ${a + 2}`);
  }
  return `${headerLines.join('\n')}\n${rows.join('\n')}\n!indices\n${faces.join('\n')}`;
}

function benchmarkParse(source: string, rounds = 3): number {
  const durations: number[] = [];
  for (let round = 0; round < rounds; round += 1) {
    const start = performance.now();
    const parsed = parseMesh(source);
    const end = performance.now();
    expect(parsed.mesh.vertexRows.length).toBeGreaterThan(0);
    durations.push(end - start);
  }
  return durations.reduce((sum, value) => sum + value, 0) / durations.length;
}

describe('parser benchmark (opt-in)', () => {
  const env = (globalThis as typeof globalThis & { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};
  const runBenchmark = Boolean(env.VTX_BENCH);
  const run = runBenchmark ? it : it.skip;
  const strict = env.VTX_BENCH_STRICT === '1';
  const cases: BenchmarkCase[] = [
    { name: 'small-indexed', vertexCount: 10000, indexed: true, targetMs: 200 },
    { name: 'medium-indexed', vertexCount: 100000, indexed: true, targetMs: 1500 },
    { name: 'large-indexed', vertexCount: 500000, indexed: true, targetMs: 8000 }
  ];

  run('measures parser + validator timing against SLO targets', () => {
    const results = cases.map((entry) => {
      const source = buildSource(entry.vertexCount, entry.indexed);
      const meanMs = benchmarkParse(source);
      return {
        case: entry.name,
        vertices: entry.vertexCount,
        meanMs: Number(meanMs.toFixed(2)),
        targetMs: entry.targetMs,
        pass: meanMs <= entry.targetMs
      };
    });

    // eslint-disable-next-line no-console
    console.table(results);

    if (strict) {
      for (const result of results) {
        expect(result.pass).toBe(true);
      }
    }
  });
});
