# Performance Validation Notes (Milestone 6)

Date: 2026-02-19

## Targets (MVP SLO)
- Small: <= 10k vertices, <= 20k triangles
  - Parse + validate <= 200 ms
  - First complete render <= 300 ms
- Medium: <= 100k vertices, <= 200k triangles
  - Parse + validate <= 1.5 s
  - First complete render <= 2.0 s
- Large: <= 500k vertices, <= 1M triangles
  - Parse + validate <= 8.0 s
  - UI remains responsive, with progress/cancel behavior

## Parser Benchmark Harness
- Command: `npm run bench:parser`
- Strict target gate (optional): `npm run bench:parser:strict`
- Implementation: `tests/perf/parserBenchmark.test.ts`

## Browser Render Validation
Use `npm run build && npm run preview` and measure:
- time from load action to first full render in viewport
- interaction responsiveness while rotating/changing controls
- recovery behavior on parse/resource failures

## Results
- Parser benchmark run completed on 2026-02-20:
  - small-indexed (10k vertices): 13.80 ms (target 200 ms) -> pass
  - medium-indexed (100k vertices): 110.02 ms (target 1500 ms) -> pass
  - large-indexed (500k vertices): 551.42 ms (target 8000 ms) -> pass
- Parser execution path now supports worker offload with progress updates and cancel action in UI.
- Remaining:
  - collect first-render timings in browser for small/medium/large fixtures (Chrome/Firefox/Safari)
  - record those browser timings on release baseline hardware

## Manual Render Timing Procedure (Release Gate)
- Build and serve locally: `npm run build && npm run preview`.
- Use the same fixture set for all runs (`small`, `medium`, `large`).
- Measure time from load action to first complete viewport render.
- Record at least 3 runs per fixture per browser; report median.
- Test browsers: latest stable desktop Chrome, Firefox, Safari.
- Record baseline hardware (CPU, RAM, GPU, OS).

## Browser Render Timing Record (Template)
- Date:
- Hardware / OS:
- Build under test (commit/tag):
- Fixture source set:
- Chrome:
  - small (3 runs / median):
  - medium (3 runs / median):
  - large (3 runs / median):
  - Notes:
- Firefox:
  - small (3 runs / median):
  - medium (3 runs / median):
  - large (3 runs / median):
  - Notes:
- Safari:
  - small (3 runs / median):
  - medium (3 runs / median):
  - large (3 runs / median):
  - Notes:
