# VTX Format (`vertex-ascii 1.0`)

## Purpose
`VTX` is a line-oriented ASCII mesh format used by this project for deterministic parse/render/export workflows.

## Header
Header starts at line 1 and ends at `!end_header`.

Required directives:
- `!format vertex-ascii 1.0`
- At least one `!attribute ...` (must include `vertex3`)
- Exactly one of:
  - `!primitive <mode>` for non-indexed geometry
  - `!faces triangles` for indexed geometry

Optional directives:
- `!index_base 0|1` (only with `!faces triangles`, default `0`)
- `!vertex_count N` (hint)
- `!face_count N` (hint)

## Body
After `!end_header`, each vertex row has fixed token count from `!attribute` declarations.

Indexed mode:
1. Vertex rows.
2. `!indices`
3. Face rows with 3 integer indices each.

Non-indexed mode:
- Only vertex rows (no `!indices` section).

## Numeric Rules
- Decimal separator: `.` or `,`
- No scientific notation
- No `NaN`, `Infinity`, `-Infinity`
- Additional spaces and tabs are treated as separators

## Known Attributes
- `vertex3` (required): 3 floats
- `normal3`: 3 floats
- `color3f`, `color4f`: float colors (0..1 recommended)
- `color3i`, `color4i`: integer colors (0..255 recommended)

Unknown attributes are allowed and parsed by declared component count.

## Primitive Modes
- `triangles`
- `triangle_strip`
- `triangle_fan`
- `points`

When `!faces triangles` is used, primitive mode is indexed triangles.

## Diagnostics Model
Diagnostics are line-aware and sorted by:
1. line number
2. diagnostic code

Severity:
- `error`: invalid mesh input that blocks correct interpretation
- `warning`: accepted input with recoverable or non-fatal issues

## Minimal Examples

### Non-indexed points
```txt
!format vertex-ascii 1.0
!attribute vertex3
!primitive points
!end_header
0 0 0
1 0 0
```

### Indexed triangle
```txt
!format vertex-ascii 1.0
!attribute vertex3
!faces triangles
!index_base 0
!end_header
0 0 0
1 0 0
0 1 0
!indices
0 1 2
```

