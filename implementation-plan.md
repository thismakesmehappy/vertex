# Vertex Implementation Plan

## Progress Snapshot (2026-02-19)
- Overall: Core app workflow is now functional end-to-end (load/edit/parse/render/export), with viewport control depth and distribution packaging significantly expanded.
- Latest verification: `npm run ci:check` passes (typecheck + tests + build).
- Distribution note: standard build is web-server oriented; offline single-file packaging target is available via `npm run build:offline`.
- Toolchain audit status (2026-02-23): dev-tooling stack upgraded (`vite`/`vitest`/ESLint 9 line); remaining `npm audit` findings are dev-only ESLint transitive `minimatch` advisories blocked by upstream `eslint-plugin-react-hooks` peer support (no supported ESLint 10 path yet).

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
- Added off-main-thread parse execution (worker) with progress reporting and cancel action for long parse runs.
- Added fixture pack improvements (`fixtures/index.html` auto-load + metadata-driven listing).
- Expanded fixture corpus and fixture-driven test coverage across required valid/invalid categories.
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
- Maintain audit policy: use `npm run audit:prod` as release/security gate and treat `npm run audit:all` as informative until `eslint-plugin-react-hooks` supports ESLint 10.
- Post-MVP: debug label source-row mapping design spike completed; see `docs/debug-label-source-mapping-plan.md`.
- Post-MVP: additional import-format expansion plan drafted; see `docs/import-format-expansion-plan.md`.

## Dev Tooling Audit Policy (2026-02-23)
- Do not run `npm audit fix --force` on `main`; it can introduce incompatible major toolchain upgrades and peer conflicts.
- Use `npm run ci:check` as the functional gate and `npm run audit:prod` for release-facing dependency risk checks.
- `npm run audit:all` remains informational for dev-tooling dependencies until the ESLint 10 upgrade path is supported by `eslint-plugin-react-hooks`.

## Post-MVP Roadmap (Requested 2026-02-20)
Status: IN PROGRESS

## Execution Run (2026-02-20)
Status: IMPLEMENTED (except explicitly deferred items)
- [x] Add multi-format input pipeline (`Auto`/`VTX`/`OBJ`/`glTF`) for file load + editor parse.
- [x] Implement OBJ importer (geometry-focused) into internal mesh model.
- [x] Implement glTF (`.gltf`) importer (geometry-focused), with diagnostics for ignored non-geometry data.
- [x] Add source-format indicator and parser mode selector in UI.
- [x] Add in-editor format conversion action (`Convert Editor To`) with data-loss warning prompts.
- [x] Keep flat shading as startup default only.
- [x] Add gesture/keyboard camera interaction (drag + arrow keys + double-click zoom in/out with Cmd/Ctrl modifier).
- [x] Remove deprecated controls (`Fit to mesh`, manual canvas-size controls).
- [x] Refactor to compact three-region UI (left fixed sidebar, right collapsible options sidebar, expanded viewport center).
- [x] Move rotation/camera controls to canvas overlays.
- [x] Convert status/diagnostics to floating collapsible panel with header indicators (dirty/warning/error).
- [x] Keep UI components shadcn-first; request new installs only if missing.
- [x] Publish VTX docs as Markdown + static HTML and link from app UI.
- [ ] Expand additional mesh imports (`PLY`, `STL`, `OFF`) (deferred by priority).
- [x] Update docs after implementation with completed scope and deferred items.

Delivered artifacts in this run:
- Multi-format parser dispatch and source-format detection.
- New importers: OBJ + glTF (`src/core/importers/obj.ts`, `src/core/importers/gltf.ts`).
- New VTX exporter for conversion workflows (`src/core/exporters/vtx.ts`).
- UI restructure with compact sidebars + central viewport interaction overlays.
- Floating status/diagnostics panel with header indicators.
- New tests for OBJ/glTF import plus updated integration coverage.
- VTX format docs: `docs/vtx-format.md`, `docs/vtx-format.html`, `public/docs/vtx-format.html`.

### Format Expansion
- Add mesh input support for `.obj` and `.gltf` (geometry-focused import path).
- Keep import scope geometry-first: positions/indices/normals/colors where present.
- Parse but ignore non-geometry glTF content (materials/textures/animations/scene extras), with explicit informational diagnostics so user knows data was skipped.
- Add a visible source-format indicator in UI status/header (example: `Source: VTX | OBJ | glTF`).
- Use the internal parsed mesh model as canonical intermediate representation; exporters (OBJ/glTF/VTX) emit from that model rather than converting through VTX text.

### Additional Formats (Lower Priority)
- Expand imports with priority order: `PLY`, `STL`, `OFF`.
- Keep these behind post-MVP milestones after OBJ/glTF import stabilization.

### VTX Format Documentation
- Publish authoritative VTX format spec with grammar, numeric rules, directives, examples, and compatibility/versioning policy.
- Keep docs easy to access offline: maintain Markdown source plus generated static HTML page.
- Link documentation from in-app UI help area.

### Interaction Model Updates
- Default shading on app startup: `flat`.
- Keep file load/reload behavior independent from startup default unless explicitly reset by user.
- Add gesture + keyboard camera controls: horizontal drag or arrow keys (`Left`/`Right`) rotate Y.
- Add gesture + keyboard camera controls: vertical drag or arrow keys (`Up`/`Down`) rotate X.
- Add gesture + keyboard camera controls: double-click zooms in.
- Add gesture + keyboard camera controls: `Cmd` (macOS) or `Ctrl` (Windows/Linux) + double-click zooms out.
- Rotation semantics: Y rotation wraps continuously and displayed value stays wrapped (for example, `-190` shown as `170` equivalent).
- Rotation semantics: X rotation remains clamped to `[-90, 90]` for all input methods.

### Deprecations
- Remove `Fit to mesh` control (camera already fits on parse/update path).
- Remove manual canvas size controls.
- Keep viewport responsive by filling available center area and recomputing camera aspect/projection on resize.

### UI Restructure
- Left fixed compact sidebar includes title/app identity, file actions (open/reload/save/save as), export controls, and editor panel.
- Right collapsible sidebar contains projection/culling/handedness/winding/shading/color/debug toggles.
- Center viewport area expands to remaining space and remains mesh-fit.
- Move rotation/camera controls into canvas overlays: X rotation below mesh (horizontal), Y rotation left of mesh (vertical), camera radius right of mesh (vertical).
- Status/diagnostics become floating panel, collapsed by default.
- No auto-open on warnings/errors.
- Add always-visible header indicators for dirty/unsaved state, warning presence, and error presence.
- Debug controls may live in right sidebar or clearly labeled floating panel.

### UI Component Policy
- Use shadcn components for all applicable UI elements by default.
- If a needed component is missing from local install, request explicit user run of `npx shadcn@latest add ...` before implementing that UI portion.

### Outstanding From Design Conversations
- Source format behavior for editor-only input (no file loaded): implement `Auto detect` with manual override (`Auto`, `VTX`, `OBJ`, `glTF`) and show `Unknown` when ambiguous.
- Add in-editor conversion action (`Convert Editor To: VTX | OBJ | glTF`) separate from export/download.
- Conversion UX must show explicit data-loss warnings when target format cannot represent all source data (for example, glTF extras/materials/textures/animations dropped in mesh-only conversions).
- Keep overall UI density compact to maximize viewport area (tight spacing/padding, compact controls, secondary panels collapsed by default).
- Internal model definition for future importer/exporter work: single canonical mesh representation (positions, optional indices, optional normals/colors, primitive, diagnostics/source metadata) used by viewer and all format serializers.

## Long-Term Roadmap - Procedural Primitive Authoring (Post-MVP)
Status: IDEA / DEFERRED
- Extend Vertex from mesh viewer/converter into a lightweight mesh authoring aid by adding procedural primitive generators.
- Keep the product architecture mesh-first: generator outputs are translated/tessellated into the same canonical mesh model used by viewer/import/export flows.
- Initial generator candidates (subject to prioritization): cube/box primitives, superellipsoids, lathe/rotation solids, Bezier-derived surfaces, and Catmull-Rom-based paths/sweeps.
- Preserve the current workflow goal: user creates/adjusts a primitive, app previews the resulting mesh immediately, then user exports or copies the mesh for use elsewhere.
- Treat curve/surface definitions as authoring inputs, not as a required new runtime geometry representation in MVP scope.
- Future enhancement path (separate milestone): optionally retain generator parameters/recipe metadata alongside generated mesh for non-destructive editing and regeneration.
