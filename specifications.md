# Vertex Project Specifications

> Superseded working spec: `implementation-plan.md` is the current source of truth for implemented scope and behavior.
> This file is retained as historical/reference context and may describe outdated MVP/post-MVP boundaries or UI controls.

## 1. Purpose
Vertex is a web-based TypeScript tool for loading a simplified text mesh format, rendering it in a WebGL viewport, validating mesh quality, and exporting geometry.

## 2. Scope
- Platform: web application (browser) only, for now.
- Rendering target: WebGL (OpenGL-style concepts, via browser APIs).
- Primary use case: manual authoring/editing of text mesh files and iterative visual inspection.

## 3. MVP vs Post-MVP
### MVP
- Load mesh text file from local machine.
- Parse and validate format with line-aware error messages.
- Render mesh in viewport.
- Manual `Reload` button to re-read file after edits/saves.
- Rotate mesh with UI controls.
- Adjust canvas and viewport proportions.
- Shading mode control to differentiate facets.
- Mesh debug tools for connectivity and index issues.
- Export to OBJ.
- Copy exported OBJ to clipboard or download as file.

### Post-MVP
- Additional export formats: glTF 2.0, PLY, FBX, USD.
- Accessibility improvements (keyboard navigation, form labeling, focus management, contrast audits).
- Editor UX for index mapping: indicate vertex/face numbers directly in the editor (for example, row gutters/inline annotations) so viewport labels map clearly to source text.

## 4. User Flow
1. User creates or edits a mesh text file.
2. User opens file in the web UI.
3. UI parses and validates file.
4. UI renders mesh and exposes controls/debug panels.
5. User edits the file externally and clicks `Reload`.
6. UI re-parses and re-renders.
7. User exports mesh (OBJ in MVP).

## 5. User Stories
- As a user, I can create a text file manually and load it into the UI.
- As a user, I can modify the file and click `Reload` to update the mesh.
- As a user, I can rotate the mesh around Y (full 360) and X (180 total range).
- As a user, I can switch color modes (solid, per-vertex, normals-as-color when available).
- As a user, I can debug broken geometry (bad indices, orphan vertices, degenerate faces).
- As a user, I can export to OBJ and copy/download the output.

## 6. File Format Specification (Locked v1.0)

### 6.1 General
- Text file is UTF-8.
- Header directives start with `!`.
- Comments start with `#`.
- Trailing comments are allowed in data lines and header lines (everything after `#` is ignored).
- Parsing is token-based, not fixed-column:
  - One or more spaces and/or tabs are treated as a single delimiter.
  - Leading and trailing whitespace on a line is ignored.
  - Multiple spaces or tabs do not change meaning.
  - Attribute parsing relies on declared attribute sizes, not visual spacing.
- Files may use `LF` or `CRLF` line endings.
- UTF-8 BOM is allowed and ignored.
- Numeric token rules:
  - Scientific notation is not allowed.
  - `NaN` and `Infinity` are not allowed.
  - Decimal separator may be `.` or `,` (both accepted).
  - Token separators are whitespace only; commas do not separate fields.
  - Thousands separators are not allowed.
- Unknown directive handling:
  - Unknown core directives are errors.
  - Unknown extension directives with prefix `!x-` are ignored with a warning.
- Duplicate directives are errors, including identical repeated values.

### 6.2 Header Directives
- `!format vertex-ascii 1.0` (required, first non-comment line)
- `!attribute <name>` (one or more, in declaration order)
  - Known attributes for MVP:
    - `vertex3` -> `x y z` float (expected range: `-1.0` to `1.0`)
    - `normal3` -> `nx ny nz` float (expected signed values; should be normalized)
    - `color3i` / `color4i` -> integer channels (`0-255`, inclusive)
    - `color3f` / `color4f` -> float channels (`0.0-1.0`)
  - Extension attributes are allowed if they follow `<name><N>` or `<name><N><i|f>` (example: `temperature2`, `temperature1f`, `weights4f`).
    - If type suffix is omitted, parser treats extension values as float tokens.
    - Parsers may ignore semantic meaning of unknown extension attributes, but must consume their declared token counts to keep row alignment correct.
- `!primitive <triangles|triangle_strip|triangle_fan|points>` (optional, default `triangles`; valid only for non-indexed files)
- `!index_base <0|1>` (optional, default `0`)
- `!faces triangles` (optional; required when indices section exists)
- `!vertex_count <int>` (optional advisory hint; mismatch should be warning, not hard error)
- `!face_count <int>` (optional advisory hint; mismatch should be warning, not hard error)
- `!end_header` (required)

### 6.3 Vertex Data Section
- One row per vertex, space-separated values.
- Row schema is the concatenation of declared `!attribute` fields in order.
- Per-row token count must exactly equal the sum of declared attribute component counts.
- Zero vertex rows are valid (empty mesh).
- Example with `vertex3 normal3 color4i`:
  - `0.0 0.5 0.0  0.0 1.0 0.0  255 0 0 255`
- The example uses grouped spacing for readability only; single/multiple spaces or tabs are equivalent.
- For unknown/unsupported attributes, corresponding tokens are parsed for alignment and validation, then ignored by MVP renderer/exporter behavior.
- Vertex data section ends at EOF or at the first blank line.
- Blank lines are not allowed inside vertex rows; the first blank line terminates the vertex section.
- If `!indices` is not present, geometry is assembled from sequential vertex order using `!primitive`:
  - `triangles`: vertex count must be divisible by 3.
  - `triangle_strip`: requires at least 3 vertices.
  - `triangle_fan`: requires at least 3 vertices.
  - `points`: each vertex is an independent point.

### 6.4 Optional Indices Section
- Optional blank line after vertex rows.
- Section starts with `!indices`.
- `!indices` may appear immediately after the last vertex row without a blank separator.
- One face per line, each line contains 3 integer indices (triangles in MVP).
- Indices are interpreted with `!index_base`.
- Whitespace rules are the same as vertex rows (tabs/multiple spaces allowed).
- If `!indices` exists, `!faces triangles` is required.
- If `!indices` exists, `!primitive` is not allowed.

### 6.5 Minimal Example
```txt
!format vertex-ascii 1.0
!attribute vertex3
!attribute normal3
!attribute color4i
!index_base 0
!faces triangles
!end_header
0 0 0   0 0 1   255 0 0 255
1 0 0   0 0 1   0 255 0 255
0 1 0   0 0 1   0 0 255 255

!indices
0 1 2
```

### 6.6 Versioning and Compatibility
- Version format is `MAJOR.MINOR`.
- `1.x` minor versions must remain backward compatible:
  - New directives must be optional.
  - New extension directives should use `!x-` and be ignorable by older parsers.
  - New extension attributes must follow `<name><N><i|f>` so token counts remain parseable.
- Major version increments indicate breaking changes.

## 7. Coordinate and Rendering Conventions
- Default coordinate system is right-handed.
- Axes: `+X` right, `+Y` up, `+Z` forward in model space.
- Front faces use counter-clockwise winding.
- Back-face culling enabled by default.

## 8. Validation and Error Model
- Validation runs on file load and `Reload`.
- Errors include line number and reason.
- Fatal errors block rendering of invalid sections.
- Validation checks include:
  - Header correctness and required directives.
  - Per-row component count and type validation.
  - Numeric format validation (no scientific notation, no `NaN`, no `Infinity`, decimal `.` or `,` accepted).
  - Index out-of-range references.
  - Degenerate faces (repeated vertex index in a triangle).
  - Orphan vertices (not referenced by any face, when indices exist).
  - Non-indexed primitive validity (for example, `triangles` requires rows mod 3 = 0).
  - Normal validity:
    - `0 0 0` normal is an error.
    - Non-zero but non-unit normals produce warning and are normalized at runtime.
  - Optional count hint mismatches (`!vertex_count`, `!face_count`) produce warnings.
- Range policy:
  - Out-of-range numeric values are errors (no silent clamping in parser or renderer).
  - This applies to vertex ranges, integer color ranges, and float color ranges.
- Required diagnostics structure:
  - `code`: stable machine-readable identifier (example: `VTX-PARSE-001`).
  - `severity`: `error` or `warning`.
  - `line` and optional `column`.
  - `message`: human-readable explanation.
  - `context` (optional): directive/value snippet.
- Diagnostics ordering must be deterministic: sort by `line` ascending, then by `code` ascending.
- Required code families:
  - `VTX-HDR-*` for header/directive issues.
  - `VTX-PARSE-*` for token/type/number parsing issues.
  - `VTX-GEO-*` for geometric validity (indices, degenerates, orphan vertices, primitive mismatch).
  - `VTX-NRM-*` for normal-specific problems.
- Initial diagnostics catalog (mandatory):
  - `VTX-HDR-001`: missing required directive.
  - `VTX-HDR-002`: duplicate directive.
  - `VTX-HDR-003`: unknown core directive.
  - `VTX-HDR-004`: invalid directive value.
  - `VTX-PARSE-001`: invalid token count for row.
  - `VTX-PARSE-002`: invalid numeric token format.
  - `VTX-PARSE-003`: disallowed numeric literal (`NaN`/`Infinity`/scientific notation).
  - `VTX-GEO-001`: index out of range.
  - `VTX-GEO-002`: degenerate face.
  - `VTX-GEO-003`: primitive assembly mismatch (for example, triangles row count not divisible by 3).
  - `VTX-GEO-004`: orphan vertex detected.
  - `VTX-NRM-001`: zero-length normal.
  - `VTX-NRM-002`: non-unit normal normalized at runtime (warning).

## 9. UI Requirements
- TypeScript implementation.
- Viewport panel with adjustable canvas width/height.
- Ratio lock/unlock (custom width:height supported).
- Camera controls (MVP minimal):
  - Projection toggle: `perspective` or `orthographic`.
  - `Fit to mesh` action to frame full geometry.
- Camera defaults (MVP):
  - Default projection: `perspective`.
  - Perspective defaults: `fov=50`, `near=0.01`, `far=1000`.
  - Initial view must auto-run `Fit to mesh` with 10% framing margin.
  - Orthographic framing should use the same fit margin and center target.
- Render mode controls:
  - Culling mode: `none`, `back`, `front`.
  - Handedness: `right-handed` (default) or `left-handed`.
  - Winding mode override: `CCW` (default) or `CW`.
  - `Reset render settings` action to restore defaults.
- Shading controls:
  - Shading mode: `unlit`, `flat`, `smooth`.
  - Default shading mode: `flat`.
- Rotation controls:
  - Y-axis slider: `-180` to `180`
  - X-axis slider: `-90` to `90`
- Color mode control:
  - Solid RGBA
  - Per-vertex color (only if file provides color attribute)
  - Normals-as-color (only if file provides normal attribute)
- `Reload` button for manual re-read of current file.
- Reload failure behavior:
  - If reload fails (for example file missing, access denied, read error), clear the viewport mesh and show a visible status note in the UI.
  - Last known diagnostics remain visible until replaced by new parse results.
- UI state persistence:
  - Across load/reload operations, keep current UI settings (camera projection, rotation controls, culling/handedness/winding, shading mode, color mode, canvas/viewport sizing, debug toggles).
  - Only mesh data and derived diagnostics are replaced on successful reload.
  - UI settings reset only on full page reload.
- Validation panel listing parse/mesh errors and warnings.
- Debug panel (MVP):
  - Wireframe overlay toggle.
  - Show face/vertex index overlay toggle.
  - Highlight orphan vertices.
  - Highlight invalid/degenerate faces.

## 10. Rendering Option Behavior
- Handedness toggle affects interpretation/render transform only (does not modify source file content).
- When handedness changes, renderer must keep face visibility consistent by updating winding/culling expectations.
- If user sets conflicting options (for example, handedness flip + opposite winding), UI should still allow it and reflect result immediately.
- Shading behavior:
  - `flat` must provide visible facet separation for easier geometry inspection.
  - `smooth` uses interpolated normals for continuous lighting.
  - `unlit` disables lighting calculations and shows base color data only.
  - If normals are missing and a lit mode is selected (`flat` or `smooth`), renderer computes normals at runtime.

## 11. Output Requirements
### MVP
- Export as OBJ.
- Support:
  - Copy OBJ text to clipboard.
  - Download OBJ as file.
- OBJ export semantics:
  - OBJ indices are always written as 1-based.
  - Default export mode is `source geometry` (based on parsed file data).
  - Runtime viewport controls (camera rotation, handedness toggle, winding/culling settings) do not modify default exported geometry.
  - OBJ export is geometry-only in MVP (vertex positions and faces; no color/normal/material payload requirements).
  - Face/vertex ordering in OBJ output preserves parsed source order (after index-base conversion).
  - Canonical numeric formatting for deterministic output:
    - Use `.` as decimal separator.
    - Do not use scientific notation.
    - Write exactly 6 fractional digits.
    - This formatting is fixed in MVP (not a user option).

### Post-MVP
- Export as glTF 2.0, PLY, FBX, USD.
- Post-MVP exporters may include colors, normals, and other attributes if supported by the target format.

## 12. Technical Stack
- Application: React + TypeScript.
- UI system: shadcn/ui components with Tailwind CSS.
- 3D rendering: three.js (React integration via `@react-three/fiber` is acceptable).
- Core logic (parser, validator, exporters): framework-agnostic TypeScript modules.

## 13. Non-Functional Requirements
- Must not hard-code a max mesh size.
- Must attempt to render any mesh size supported by browser + GPU.
- On resource exhaustion/failure, UI must fail gracefully with explicit error message (no crash loop).
- Keep interactions responsive for typical editing workflows (load, rotate, reload).
- Parser should run off the main UI thread for large files (for example, Web Worker).
- Long parse operations should show progress and provide a cancel option.
- Memory or GPU allocation failures must recover to a usable UI state.
- Post-MVP can introduce advanced camera controls (FOV, clipping planes, orbit/dolly/pan tuning).
- Supported browsers (MVP): latest stable desktop versions of Chrome, Firefox, and Safari.
- Performance SLOs (MVP):
  - Small fixture (<= 10k vertices, <= 20k triangles): parse+validate <= 200 ms; first complete render <= 300 ms.
  - Medium fixture (<= 100k vertices, <= 200k triangles): parse+validate <= 1.5 s; first complete render <= 2.0 s.
  - Large fixture (<= 500k vertices, <= 1M triangles): parse+validate <= 8 s with visible progress; UI remains responsive and cancelable during parse.
  - SLO measurement baseline: release build on a modern consumer laptop (Apple M1 class or equivalent), no CPU throttling.

## 14. Acceptance Criteria (MVP)
1. Given a valid file, when loaded, then mesh renders without validation errors.
2. Given an edited file, when user clicks `Reload`, then viewport updates to new geometry.
3. Given malformed header/data, when loaded, then UI shows line-specific errors.
4. Given out-of-range indices, when loaded, then invalid connectivity is reported.
5. Given valid mesh, when user exports OBJ, then output is downloadable and copyable.
6. Given viewport ratio changes, when user updates width/height or ratio, then canvas updates responsively.
7. Given any valid mesh, when user changes culling/handedness/winding, then renderer updates immediately.
8. Given any valid mesh, when user switches shading mode (`unlit`, `flat`, `smooth`), then viewport updates immediately and `flat` visibly differentiates facets.
9. Given no indices section, when file declares `!primitive`, then geometry assembly follows that primitive mode.
10. Given non-zero non-unit normals, when mesh is rendered in lit mode, then normals are normalized and warning is shown.
11. Given source indices in either base (`0` or `1`), when exported as OBJ, then output indices are 1-based.
12. Given duplicate directives in header, when file is loaded, then parsing fails with explicit diagnostic code.
13. Given out-of-range numeric values, when file is loaded, then parsing fails (no automatic clamping).
14. Given trailing comments and mixed line endings (`LF`/`CRLF`) with optional BOM, when file is loaded, then parsing succeeds.
15. Given any loaded mesh, when user toggles projection mode, then viewport updates between perspective and orthographic views.
16. Given OBJ export in MVP, when file is exported, then output contains geometry only.
17. Given `!indices` section is present, when `!primitive` is also present, then parsing fails with explicit diagnostic code.
18. Given OBJ export, when file is exported, then face index ordering matches parsed source ordering (converted to OBJ 1-based indices).
19. Given multiple diagnostics, when shown in UI or API output, then entries are ordered by line then code.
20. Given reload fails due to file access/read issues, when user clicks `Reload`, then viewport mesh is cleared and a status note is shown.
21. Given user-configured controls, when mesh is reloaded successfully, then settings persist and only mesh/diagnostics update.

## 15. Testing Requirements
- Unit tests are required for parser, validator, normal handling, primitive assembly, and OBJ export.
- Include fixture-based tests using a maintained corpus under version control (for example `tests/fixtures`).
- Integration/UI tests are required for core user workflows:
  - File load and render success path.
  - `Reload` updates rendered geometry.
  - Projection toggle (`perspective`/`orthographic`) updates viewport behavior.
  - Render settings toggles (culling/handedness/winding/shading) update viewport state.
  - OBJ export action produces expected downloadable/copyable output.
- Required fixture categories:
  - Valid minimal files (indexed and non-indexed).
  - Valid files with tabs/multiple spaces, commas as decimal separator, BOM, and CRLF.
  - Invalid header/directive files (unknown core directives, duplicate directives).
  - Invalid numeric/token files (`NaN`, `Infinity`, scientific notation, malformed numbers).
  - Invalid geometry files (out-of-range indices, degenerate faces, primitive count mismatch, zero normals).
- Diagnostics tests must assert stable error/warning `code` values in addition to message text.
- CI quality gate is strict: all required unit tests, integration/UI tests, build, and type-check must pass before merge/release.

## 16. Reference Fixture Pack
- MVP must include an easily accessible static HTML index page (for example `fixtures/index.html`) listing reference fixture files and expected outcomes.
- The fixture index page should include, at minimum:
  - fixture name
  - purpose/category (valid, invalid-header, invalid-numeric, invalid-geometry, etc.)
  - expected parse/render result
  - expected primary diagnostic code(s), when invalid
- Post-MVP may add an in-application fixture browser UI with preview and one-click load.

## 17. Security and Privacy
- MVP processes mesh files locally in the browser runtime.
- By default, MVP must not upload mesh files or parsed geometry to remote services.
- Any network access introduced after MVP must be explicit, documented, and user-visible.
- Error messages and diagnostics shown in UI should avoid exposing unnecessary environment/path details.

## 18. Telemetry Policy
- MVP telemetry is disabled by default.
- If telemetry is introduced after MVP, it must be explicit opt-in.
- Telemetry events must never include raw mesh file contents unless explicitly enabled by the user for a debug session.
- Telemetry configuration state (enabled/disabled) must be visible in the UI when telemetry capabilities exist.

## 19. Application Release and Versioning
- Application versioning follows Semantic Versioning (`MAJOR.MINOR.PATCH`).
- Breaking user-facing or API behavior changes require a major version bump.
- Backward-compatible feature additions require a minor version bump.
- Backward-compatible fixes require a patch version bump.
- Release gate remains strict: all required tests, build, and type-check must pass before release tagging.
