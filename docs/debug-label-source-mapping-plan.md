# Debug Label Source Mapping Plan (`vN` / `fN`)

Date: 2026-02-23
Status: Design spike (post-MVP)

## Problem
- Viewport debug labels currently show render indices only (`v0`, `f0`), which is useful for geometry inspection but not for tracing issues back to editor/source rows.
- Diagnostics are line-aware, but the viewport overlay is not.
- Users debugging malformed or unexpected geometry need a bridge from viewport labels to source rows.

## Current State (Relevant Facts)
- Canonical mesh model already stores source line arrays:
  - `mesh.vertexRowLines` (per vertex row)
  - `mesh.indexRowLines` (per indexed face row)
- VTX parser populates line mappings from source rows.
- OBJ importer populates line mappings (`v` and `f` rows, triangulated faces map to original `f` line).
- glTF importer currently uses synthetic line values (`1`) because imported JSON/buffer geometry is not line-mapped at row granularity.
- `src/viewer/MeshViewport.tsx` builds overlay labels directly from render buffers and currently emits `v{index}` / `f{index}` only.

## Goal
- Make debug labels optionally show source-row context, so users can correlate viewport geometry with source text.
- Preserve current lightweight overlay behavior for normal use.

## Non-Goals (This Phase)
- No click-to-select or bidirectional editor highlighting yet.
- No per-token/column mapping.
- No full glTF accessor-to-JSON-line mapping (glTF may remain coarse/unknown initially).

## Recommended UX
- Keep existing toggles (`Vertex Labels`, `Face Labels`) unchanged.
- Add a debug label mode control (post-MVP) with:
  - `Index` (default): `v12`, `f7`
  - `Index + Source`: `v12 @ L34`, `f7 @ L89`
- If a source line is unknown/synthetic:
  - Display `@ src?` or omit the suffix (prefer explicit `src?` to avoid false confidence)
- Keep label count limits unchanged to control overlay cost.

## Data Model Proposal (Minimal Churn)
- Do not change the canonical `MeshData` layout for the first pass.
- Derive label metadata from existing arrays during render-data preparation:
  - Vertex label source line:
    - `mesh.vertexRowLines[vertexIndex]` when render vertex order matches canonical row order
  - Face label source line:
    - indexed triangles: `mesh.indexRowLines[faceIndex]`
    - non-indexed triangles: derive from triangle's first vertex row line (or `null` if ambiguous)
- Add optional render-layer metadata (not parser-layer schema changes first):
  - `renderData.vertexSourceLines?: Int32Array | number[]`
  - `renderData.faceSourceLines?: Int32Array | number[]`

Rationale:
- Keeps parser/importer contracts stable.
- Concentrates complexity where label text is built.
- Allows incremental rollout without touching exporters or validators.

## Implementation Slices

### Slice 1: Render Metadata Plumbing (recommended first)
- Extend render-data assembly to carry `vertexSourceLines` / `faceSourceLines`.
- Populate from canonical mesh line arrays where deterministic.
- Use `-1` sentinel (or `null`) for unknown/unavailable source line.

Acceptance:
- No visible UI change yet.
- Unit coverage for mapping arrays from sample meshes (VTX indexed, VTX non-indexed, OBJ indexed, glTF).

### Slice 2: Overlay Text Composition
- Add a label formatting mode parameter to `DebugIndexOverlay`.
- Render `vN @ Lx` / `fN @ Lx` when mode requests source context and line is known.
- Render `vN @ src?` / `fN @ src?` when unavailable.

Acceptance:
- Existing behavior unchanged in default mode.
- Snapshot/DOM tests verify text formatting.

### Slice 3: UI Control + Persistence
- Add compact control in debug section (right sidebar) for label mode.
- Persist preference with existing debug render settings.

Acceptance:
- Toggle survives reload/settings persistence path.
- Integration test covers mode persistence and display.

### Slice 4: Editor Correlation Enhancements (future)
- Optional hover sync:
  - hover label -> highlight source line in editor
  - hover diagnostic/source row -> highlight matching label
- This requires editor/view shared selection state and should be a separate milestone.

## Format-Specific Mapping Notes

### VTX
- Strong mapping quality.
- `vertexRowLines` and `indexRowLines` are directly meaningful.

### OBJ
- Good mapping quality with importer caveats:
  - triangulated polygons produce multiple `fN` labels mapping to the same OBJ face line (expected and useful)
  - deduplicated render vertices may represent repeated face-vertex pairs; importer currently maps generated rows to face line, not original `v` line, when faces are present
- This is acceptable for first pass, but document semantics as "generated mesh row source", not "original OBJ declaration source" in all cases.

### glTF
- Weak mapping quality today.
- Imported rows/faces currently map to synthetic line `1`; better to surface `src?` than pretend line `1` is meaningful.
- Future enhancement (if needed): preserve coarse provenance labels such as `glTF:POSITION`, `glTF:indices`, `mesh[0].primitive[0]` instead of numeric line.

## Risks / Tradeoffs
- Source-line mapping can create false precision if semantics are unclear (especially OBJ dedup / glTF generated rows).
- Keeping parser schema unchanged minimizes churn, but later richer provenance may require a dedicated metadata type.
- Overlay text density increases; label mode should remain opt-in.

## Suggested First Implementation Target
- Implement Slices 1-2 only.
- Ship with a hidden/internal flag or default `Index` mode if UI space is tight.
- Defer editor hover sync and richer provenance until after usability feedback.
