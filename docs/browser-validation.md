# Browser Validation Checklist (Milestone 6)

Date: 2026-02-19  
Scope: desktop latest stable releases for Chrome, Firefox, Safari.

## Core Workflow Checks
- Open local file (`.vtx`) and render valid mesh.
- Parse malformed file and verify line-aware diagnostics appear.
- Edit in editor, run parse, verify viewport updates.
- Export OBJ and glTF (indexed/non-indexed) and verify output file downloads.
- Copy export output to clipboard.

## Browser-Specific Capability Checks
- Chrome:
  - `showOpenFilePicker` flow available.
  - Reload button visible and functional.
  - Save / Save As available with overwrite confirmation.
- Firefox:
  - Fallback file input flow available.
  - Reload/Save buttons hidden (no file-handle API).
  - VTX export option available.
- Safari:
  - Fallback file input flow available.
  - Reload/Save buttons hidden (no file-handle API).
  - VTX export option available.

## Render/Viewport Checks
- Projection toggle: perspective <-> orthographic works.
- Culling / handedness / winding updates render immediately.
- Shading modes (`unlit`, `flat`, `smooth`) render correctly.
- Color mode priority and switching:
  - per-vertex preferred over normals over solid.
  - solid color controls enabled only in solid mode.
- Viewport width/height changes apply immediately.
- Ratio lock:
  - lock toggle works.
  - custom `W:H` ratio respected when locked.
  - unlocked mode allows independent width/height edits.

## Status
- Checklist template added.
- Execute and fill pass/fail notes before MVP release.
