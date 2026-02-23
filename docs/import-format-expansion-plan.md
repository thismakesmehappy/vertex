# Import Format Expansion Plan (`PLY`, `STL`, `OFF`)

Date: 2026-02-23
Status: Post-MVP planning

## Goal
- Expand mesh-only import coverage beyond VTX/OBJ/glTF while preserving the current canonical mesh model and diagnostics style.
- Keep scope geometry-first: positions, optional normals/colors, indices/topology only where representable.

## Constraints (Current Architecture)
- Canonical internal model is mesh-first and currently triangle/point oriented.
- glTF import is intentionally strict for primitive topology (triangle-only in mesh-only mode).
- Parser dispatch and format detection are centralized (`src/core/parser/sourceFormat.ts`, `src/core/parser/parseByFormat.ts`).
- Viewer/exporters expect canonical mesh output, so new formats should normalize into the same `MeshData`.

## Recommendation: Implementation Order (Lower Risk)
1. `STL`
2. `OFF`
3. `PLY`

Rationale:
- `STL` has high practical value and simple geometry scope (triangles, optional normals).
- `OFF` is simple ASCII and good for validating polygon triangulation + parser diagnostics patterns.
- `PLY` is the most flexible and highest complexity (property-driven schema, ASCII/binary variants, optional colors/normals, varied face payloads).

Note:
- This differs from the earlier placeholder priority (`PLY`, `STL`, `OFF`) in `implementation-plan.md`.
- If user demand strongly favors PLY interoperability, keep PLY first, but expect more implementation/test time and edge cases.

## Scope by Format (MVP-for-each)

### STL (Recommended First)
Support:
- ASCII STL
- Binary STL
- Triangle facets only (native STL shape)
- Facet normals:
  - import when present
  - tolerate inconsistent normals with warnings

Ignore / defer:
- Color extensions in binary STL (vendor-specific)
- Non-standard metadata blocks

Canonical mapping:
- Positions -> `vertex3`
- Normals -> `normal3` (optional; may be recomputed/left as provided depending current validator behavior)
- Triangles -> indexed or de-duplicated rows (implementation choice)

Diagnostics expectations:
- invalid header / malformed facet rows
- truncated binary STL
- triangle count mismatch in binary STL
- non-finite numeric values

### OFF (Second)
Support:
- ASCII `OFF`
- Optionally `COFF` (vertex colors) if small incremental cost
- Polygon faces triangulated fan-style

Ignore / defer:
- `NOFF` / `nOFF` / other OFF variants unless needed
- comments/extensions beyond baseline syntax

Canonical mapping:
- Vertex rows -> `vertex3` (+ optional `color3f/color4f` or `color3i/color4i` policy decision)
- Polygon faces -> triangulated indexed triangles

Diagnostics expectations:
- header invalid/missing counts
- malformed vertex rows / face rows
- face vertex count mismatch
- index out of range

### PLY (Third, Most Complex)
Support (phase 1):
- ASCII PLY only
- `format ascii 1.0`
- `vertex` and `face` elements only
- `x/y/z` required
- optional normals (`nx/ny/nz`)
- optional colors (`red/green/blue[/alpha]`)
- face list property for indices (triangulate polygons)

Defer:
- binary little-endian / big-endian
- arbitrary custom elements/properties beyond preserved warning diagnostics
- texture coordinates / materials

Canonical mapping:
- Property-driven extraction into `vertex3`, optional `normal3`, optional color attributes
- Face list -> indexed triangles

Diagnostics expectations:
- unsupported `format`
- malformed header/property declarations
- unsupported list types
- row length mismatch
- invalid face list counts / indices

## Cross-Cutting Design Decisions (Needed Before Coding)

1. Triangulation policy for polygon faces (`OFF`, `PLY`)
- Recommended now: simple fan triangulation with warning on non-convex/self-intersecting ambiguity not detected.
- Future: geometry-aware triangulation if needed.

2. Vertex deduplication policy
- Option A (recommended): preserve source vertex rows when format already indexes vertices; keep indices as imported.
- Option B: deduplicate aggressively on import.

Recommendation:
- Prefer A for traceability and debug-label source mapping.

3. Color normalization policy
- Keep canonical behavior aligned with current VTX/glTF conventions:
  - integer colors when source is integer byte-like
  - float colors when source is normalized/float
- Document exact mapping per format to avoid conversion surprises.

4. Strictness vs best-effort
- Recommended: correctness-first with explicit warnings/errors; avoid silent coercion when topology is unsupported or malformed.

## Implementation Slices

### Slice A: Parser Dispatch + Detection Scaffolding
- Extend `MeshSourceFormat` / `ParseInputFormat` to include `stl`, `off`, `ply`.
- Add filename detection in `detectFormatFromFileName`.
- Add text detection heuristics in `detectFormatFromText`:
  - `solid ...` heuristic for ASCII STL (weak; treat carefully)
  - `OFF` / `COFF`
  - `ply` + `format`
- Update unknown-format diagnostic text.

### Slice B: STL Importer
- Add `src/core/importers/stl.ts`
- ASCII + binary detection + parser
- Tests:
  - ASCII valid / malformed
  - binary valid / truncated
  - count mismatch diagnostics

### Slice C: OFF Importer
- Add `src/core/importers/off.ts`
- Basic OFF parser + polygon triangulation
- Tests:
  - valid triangles/quads
  - malformed counts/indices
  - comments/blank lines handling

### Slice D: PLY Importer (ASCII)
- Add `src/core/importers/ply.ts`
- Header parser + element/property schema
- Vertex/face extraction and triangulation
- Tests:
  - minimal vertex+face mesh
  - normals/colors variants
  - unsupported format/property diagnostics

### Slice E: UI Integration + Conversion UX
- Extend parse-mode selector (`Auto`, `VTX`, `OBJ`, `glTF`, + new formats)
- Extend source-format indicator labels
- Extend convert/export UX only if exporter support exists (likely parse-only initially)
- Ensure data-loss warnings remain accurate

## Testing Strategy
- Unit tests per importer with small inline fixtures and malformed cases
- Fixture corpus additions for valid/invalid examples (`fixtures/`)
- Integration tests:
  - parse-mode detection and manual override
  - source-format indicator updates
  - diagnostics rendering for malformed imports

## Delivery Strategy (Pragmatic)
- Ship `STL` first as an isolated milestone.
- Reassess user demand and bug rate before `OFF` and `PLY`.
- Keep `PLY` ASCII-only in first pass; only add binary PLY if real demand justifies complexity.
