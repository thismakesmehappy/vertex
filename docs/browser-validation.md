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

## Results (2026-02-20)
- Automated workflow checks (`npm run ci:check`) passed:
  - load/render workflow
  - parse diagnostics display
  - export controls
  - ratio lock behavior
  - render/debug toggles persistence
- Browser capability model validated in-app:
  - File System Access path enabled when supported (`showOpenFilePicker` / `showSaveFilePicker`)
  - Fallback file-input path active when not supported
- Manual desktop browser sweep:
  - Chrome: pending manual run in this environment
  - Firefox: pending manual run in this environment
  - Safari: pending manual run in this environment

## Manual Run Procedure (Release Gate)
- Run `npm run build && npm run preview`.
- Validate on latest stable desktop Chrome, Firefox, and Safari using the checklist above.
- Record pass/fail per browser below with notes for any deviations.
- Re-run `npm run ci:check` after any fixes before release.

## Manual Run Record (Template)
- Date:
- Hardware / OS:
- Build under test (commit/tag):
- Chrome:
  - Core workflow: pending
  - Browser capability checks: pending
  - Render/viewport checks: pending
  - Notes:
- Firefox:
  - Core workflow: pending
  - Browser capability checks: pending
  - Render/viewport checks: pending
  - Notes:
- Safari:
  - Core workflow: pending
  - Browser capability checks: pending
  - Render/viewport checks: pending
  - Notes:
