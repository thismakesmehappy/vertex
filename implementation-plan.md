# Vertex Implementation Plan

## Milestone 1 - Project Foundation
- Set up React + Vite + TypeScript baseline.
- Add Tailwind and shadcn-style component structure.
- Add strict scripts for `typecheck`, `test`, and `build`.

Deliverables:
- Running app shell with viewport placeholder and control panel.
- CI gate script that enforces tests + build + type-check.

Mapped acceptance criteria:
- 6, 15, 21 (UI control framework and behavior scaffolding)

## Milestone 2 - Mesh Format Parser and Diagnostics
- Implement tokenizer and parser for `vertex-ascii 1.0`.
- Implement deterministic diagnostics with mandatory code families.
- Enforce duplicate directive errors and numeric rules.

Deliverables:
- Parser module returning structured mesh + diagnostics.
- Unit tests for valid/invalid header and numeric paths.

Mapped acceptance criteria:
- 3, 12, 13, 14, 17, 19

## Milestone 3 - Geometry Assembly and Validation
- Implement non-indexed primitive assembly and indexed triangles.
- Enforce index range, degenerate face checks, and orphan detection.
- Handle normal validation and normalization behavior.

Deliverables:
- Validator module with code-based diagnostics.
- Fixture-driven unit tests for geometry validity.

Mapped acceptance criteria:
- 4, 9, 10

## Milestone 4 - Viewer and Render Controls
- Integrate Three.js via React Three Fiber.
- Add projection toggle, culling, handedness/winding controls, and shading modes.
- Ensure reload behavior keeps settings but updates mesh/diagnostics.

Deliverables:
- Interactive viewport with runtime render toggles.
- Integration tests for projection and control persistence.

Mapped acceptance criteria:
- 1, 2, 7, 8, 15, 20, 21

## Milestone 5 - OBJ Export and Fixture Experience
- Implement deterministic OBJ exporter (1-based indices, fixed number formatting).
- Add clipboard/download actions.
- Publish reference fixture index HTML and expected outcomes.

Deliverables:
- OBJ export module + tests.
- `fixtures/index.html` and starter fixture corpus.

Mapped acceptance criteria:
- 5, 11, 16, 18

## Milestone 6 - Performance and Browser Validation
- Measure parser/render SLOs for small/medium/large fixtures.
- Verify latest stable Chrome, Firefox, Safari desktop behavior.
- Confirm graceful failure on reload and resource issues.

Deliverables:
- Benchmark notes and browser compatibility check report.
- Regression checklist for release.

Mapped acceptance criteria:
- Non-functional requirements section

## Definition of Done
- All acceptance criteria validated.
- Unit and integration/UI tests passing.
- Fixture pack available through static HTML index.
- `npm run ci:check` passes.
