# Vertex Implementation Plan

## Progress Snapshot (2026-02-19)
- Overall: Core app workflow is now functional end-to-end (load/edit/parse/render/export), with viewport control depth and distribution packaging significantly expanded.
- Latest verification: `npm run ci:check` passes (typecheck + tests + build).
- Distribution note: standard build is web-server oriented; offline single-file packaging target is available via `npm run build:offline`.

## Completed Since Last Snapshot
- Added file-handle based workflow for compatible browsers (open/reload/save/save-as) with safe fallback file input for other browsers.
- Added editable source panel (live editor) and parse flow controls (manual parse and auto-parse mode).
- Added unsaved/export-dirty tracking in status panel and export control cues.
- Added export format selector with OBJ + glTF and indexed/non-indexed glTF topology control.
- Added orbit-camera-based interaction model (camera rotates around mesh; mesh remains fixed in world space).
- Added richer viewport references: 3-plane guides, axis direction labels, axis/grid style parameterization via `src/viewer/viewportStyle.ts`.
- Added viewport ratio lock/unlock with custom `W:H` ratio input and integration coverage.
- Added parser/validator line-aware diagnostics for vertex/index/hint-derived issues.
- Added milestone-6 validation artifacts (`docs/performance-validation.md`, `docs/browser-validation.md`) and parser benchmark harness (`npm run bench:parser`).
- Added fixture pack improvements (`fixtures/index.html` auto-load + metadata-driven listing).
- Added additional fixture corpus files (valid + invalid coverage expansion).
- Added offline packaging target (`build:offline`) to produce a self-contained HTML bundle.

## Milestone 1 - Project Foundation
Status: DONE
- Set up React + Vite + TypeScript baseline.
- Add Tailwind and shadcn-style component structure.
- Add strict scripts for `typecheck`, `test`, and `build`.

Deliverables:
- Running app shell with viewport placeholder and control panel.
- CI gate script that enforces tests + build + type-check.

Mapped acceptance criteria:
- 6, 15, 21 (UI control framework and behavior scaffolding)

## Milestone 2 - Mesh Format Parser and Diagnostics
Status: DONE (MVP)
- Implement tokenizer and parser for `vertex-ascii 1.0`.
- Implement deterministic diagnostics with mandatory code families.
- Enforce duplicate directive errors and numeric rules.

Deliverables:
- Parser module returning structured mesh + diagnostics.
- Unit tests for valid/invalid header and numeric paths.

Mapped acceptance criteria:
- 3, 12, 13, 14, 17, 19

## Milestone 3 - Geometry Assembly and Validation
Status: DONE (MVP)
- Implement non-indexed primitive assembly and indexed triangles.
- Enforce index range, degenerate face checks, and orphan detection.
- Handle normal validation and normalization behavior.

Deliverables:
- Validator module with code-based diagnostics.
- Fixture-driven unit tests for geometry validity.

Mapped acceptance criteria:
- 4, 9, 10

## Milestone 4 - Viewer and Render Controls
Status: DONE (MVP)
- Integrate Three.js via React Three Fiber.
- Add projection toggle, culling, handedness/winding controls, and shading modes.
- Ensure reload behavior keeps settings but updates mesh/diagnostics.

Deliverables:
- Interactive viewport with runtime render toggles.
- Integration tests for projection and control persistence.

Mapped acceptance criteria:
- 1, 2, 7, 8, 15, 20, 21

## Milestone 5 - OBJ Export and Fixture Experience
Status: IN PROGRESS (MVP core complete; corpus expansion ongoing)
- Implement deterministic OBJ exporter (1-based indices, fixed number formatting).
- Add clipboard/download actions.
- Publish reference fixture index HTML and expected outcomes.

Deliverables:
- OBJ export module + tests.
- `fixtures/index.html` and starter fixture corpus.

Mapped acceptance criteria:
- 5, 11, 16, 18

## Milestone 6 - Performance and Browser Validation
Status: IN PROGRESS
- Measure parser/render SLOs for small/medium/large fixtures.
- Verify latest stable Chrome, Firefox, Safari desktop behavior.
- Confirm graceful failure on reload and resource issues.

Deliverables:
- Benchmark notes and browser compatibility check report.
- Regression checklist for release.

Mapped acceptance criteria:
- Non-functional requirements section

## Milestone 7 - Packaging and Delivery
Status: DONE (initial target)
- Add standard web build + preview workflow.
- Add self-contained offline packaging target.

Deliverables:
- `npm run build` (server-served app artifacts).
- `npm run build:offline` generating `dist-offline/vertex-offline.html`.

## Definition of Done
- All acceptance criteria validated.
- Unit and integration/UI tests passing.
- Fixture pack available through static HTML index.
- `npm run ci:check` passes.

## Current Gaps
- Complete browser-side first-render timing measurements and record them in `docs/performance-validation.md`.
- Execute manual browser validation (Chrome/Firefox/Safari) and record pass/fail notes in `docs/browser-validation.md`.
- Expand automated fixture tests further to fully cover every required fixture category from the spec.
- Implement non-functional parser UX items from spec section 13:
  - off-main-thread parse for large files (Web Worker),
  - progress indicator and cancel support for long parse runs.
- Post-MVP: design editor-side mapping for viewport debug labels (`vN`/`fN`) with explicit source-row indicators.
