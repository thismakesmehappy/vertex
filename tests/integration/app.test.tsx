import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { App } from '../../src/App';

const VALID_FILE_CONTENT = `!format vertex-ascii 1.0
!attribute vertex3
!primitive points
!end_header
0 0 0`;

const VALID_INDEXED_FILE_CONTENT = `!format vertex-ascii 1.0
!attribute vertex3
!faces triangles
!end_header
0 0 0
0.8 0 0
0 0.8 0
!indices
0 1 2`;

const NORMALS_FILE_CONTENT = `!format vertex-ascii 1.0
!attribute vertex3
!attribute normal3
!primitive triangles
!end_header
-0.8 -0.8 0 1 0 0
0.8 -0.8 0 0 1 0
0 0.8 0 0 0 1`;

const COLOR_AND_NORMALS_FILE_CONTENT = `!format vertex-ascii 1.0
!attribute vertex3
!attribute normal3
!attribute color3f
!primitive triangles
!end_header
-0.8 -0.8 0 1 0 0 1 0 0
0.8 -0.8 0 0 1 0 0 1 0
0 0.8 0 0 0 1 0 0 1`;

describe('App integration scaffold', () => {
  it('keeps UI settings across reload', async () => {
    const user = userEvent.setup();
    const liveFile = new File([VALID_FILE_CONTENT], 'mesh.vtx', { type: 'text/plain' });
    const liveHandle = {
      name: 'mesh.vtx',
      getFile: vi.fn().mockResolvedValue(liveFile)
    };
    const originalOpenPicker = (window as Window & { showOpenFilePicker?: unknown }).showOpenFilePicker;
    (window as Window & { showOpenFilePicker?: unknown }).showOpenFilePicker = vi.fn().mockResolvedValue([liveHandle]);
    render(<App />);

    await user.click(screen.getByRole('button', { name: 'Open File' }));
    expect(await screen.findByText(/Selected: mesh\.vtx/)).toBeInTheDocument();

    const projection = screen.getByRole('combobox', { name: 'Projection' });
    await user.click(projection);
    await user.click(screen.getByRole('option', { name: 'orthographic' }));

    await user.click(screen.getByRole('button', { name: 'Reload' }));

    expect(screen.getByRole('combobox', { name: 'Projection' })).toHaveTextContent('orthographic');
    (window as Window & { showOpenFilePicker?: unknown }).showOpenFilePicker = originalOpenPicker;
  });

  it('loads a file and shows diagnostics summary', async () => {
    const user = userEvent.setup();
    render(<App />);

    const fileInput = screen.getByLabelText('Mesh File');
    const file = new File([VALID_FILE_CONTENT], 'mesh.vtx', { type: 'text/plain' });
    await user.upload(fileInput, file);

    expect(screen.getByText(/^Status$/)).toBeInTheDocument();
    expect(screen.getByText(/Errors:/)).toBeInTheDocument();
    expect(screen.getByText(/Selected: mesh.vtx/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Fit to mesh' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Download' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Copy' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Reload' })).not.toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Export Format' })).toHaveTextContent('obj');
    expect(screen.getByRole('combobox', { name: 'Topology' })).toHaveTextContent('indexed');
  });

  it('applies render toggles to viewport and resets defaults', async () => {
    const user = userEvent.setup();
    render(<App />);

    const fileInput = screen.getByLabelText('Mesh File');
    const file = new File([VALID_FILE_CONTENT], 'mesh.vtx', { type: 'text/plain' });
    await user.upload(fileInput, file);

    await user.click(screen.getByRole('combobox', { name: 'Projection' }));
    await user.click(screen.getByRole('option', { name: 'orthographic' }));

    await user.click(screen.getByRole('combobox', { name: 'Culling' }));
    await user.click(screen.getByRole('option', { name: 'front' }));

    await user.click(screen.getByRole('combobox', { name: 'Shading' }));
    await user.click(screen.getByRole('option', { name: 'smooth' }));

    const viewport = screen.getByTestId('mesh-viewport');
    expect(viewport).toHaveAttribute('data-projection', 'orthographic');
    expect(viewport).toHaveAttribute('data-culling', 'front');
    expect(viewport).toHaveAttribute('data-shading', 'smooth');

    await user.click(screen.getByRole('button', { name: 'Reset render settings' }));

    expect(viewport).toHaveAttribute('data-projection', 'perspective');
    expect(viewport).toHaveAttribute('data-culling', 'back');
    expect(viewport).toHaveAttribute('data-shading', 'flat');
  });

  it('connects export format and topology controls', async () => {
    const user = userEvent.setup();
    render(<App />);

    const fileInput = screen.getByLabelText('Mesh File');
    const file = new File([VALID_FILE_CONTENT], 'mesh.vtx', { type: 'text/plain' });
    await user.upload(fileInput, file);

    expect(screen.getByRole('combobox', { name: 'Topology' })).toHaveTextContent('indexed');

    await user.click(screen.getByRole('combobox', { name: 'Export Format' }));
    await user.click(screen.getByRole('option', { name: /gltf/i }));

    await user.click(screen.getByRole('combobox', { name: 'Topology' }));
    await user.click(screen.getByRole('option', { name: 'non-indexed' }));

    expect(screen.getByRole('combobox', { name: 'Export Format' })).toHaveTextContent('gltf');
    expect(screen.getByRole('combobox', { name: 'Topology' })).toHaveTextContent('non-indexed');
  });

  it('applies debug toggles to viewport and resets them', async () => {
    const user = userEvent.setup();
    render(<App />);

    const fileInput = screen.getByLabelText('Mesh File');
    const file = new File([VALID_INDEXED_FILE_CONTENT], 'mesh.vtx', { type: 'text/plain' });
    await user.upload(fileInput, file);

    const viewport = screen.getByTestId('mesh-viewport');
    expect(viewport).toHaveAttribute('data-debug-wireframe', 'off');
    expect(viewport).toHaveAttribute('data-debug-vertex-indices', 'off');
    expect(viewport).toHaveAttribute('data-debug-face-indices', 'off');
    expect(viewport).toHaveAttribute('data-debug-orphans', 'off');
    expect(viewport).toHaveAttribute('data-debug-degenerates', 'off');

    await user.click(screen.getByRole('button', { name: 'Wireframe overlay' }));
    await user.click(screen.getByRole('button', { name: 'Show vertex indices' }));
    await user.click(screen.getByRole('button', { name: 'Show face indices' }));
    await user.click(screen.getByRole('button', { name: 'Highlight orphan vertices' }));
    await user.click(screen.getByRole('button', { name: 'Highlight degenerate faces' }));

    expect(viewport).toHaveAttribute('data-debug-wireframe', 'on');
    expect(viewport).toHaveAttribute('data-debug-vertex-indices', 'on');
    expect(viewport).toHaveAttribute('data-debug-face-indices', 'on');
    expect(viewport).toHaveAttribute('data-debug-orphans', 'on');
    expect(viewport).toHaveAttribute('data-debug-degenerates', 'on');

    await user.click(screen.getByRole('button', { name: 'Reset render settings' }));

    expect(viewport).toHaveAttribute('data-debug-wireframe', 'off');
    expect(viewport).toHaveAttribute('data-debug-vertex-indices', 'off');
    expect(viewport).toHaveAttribute('data-debug-face-indices', 'off');
    expect(viewport).toHaveAttribute('data-debug-orphans', 'off');
    expect(viewport).toHaveAttribute('data-debug-degenerates', 'off');
  });

  it('supports optional ratio lock and updates paired dimension only when enabled', async () => {
    const user = userEvent.setup();
    render(<App />);

    const fileInput = screen.getByLabelText('Mesh File');
    const file = new File([VALID_FILE_CONTENT], 'mesh.vtx', { type: 'text/plain' });
    await user.upload(fileInput, file);

    const widthInput = screen.getByRole('spinbutton', { name: 'Canvas size (requested)' });
    const heightInput = document.getElementById('viewport-height') as HTMLInputElement;
    const ratioInput = screen.getByLabelText('Ratio (W:H)');
    const ratioLockButton = screen.getByRole('button', { name: 'Ratio lock' });

    expect(ratioLockButton).toHaveTextContent('Ratio lock off');
    fireEvent.change(widthInput, { target: { value: '640' } });
    expect(heightInput.value).toBe('560');

    await user.click(ratioLockButton);
    expect(ratioLockButton).toHaveTextContent('Ratio lock on');
    await user.clear(ratioInput);
    await user.type(ratioInput, '16:9');
    fireEvent.change(widthInput, { target: { value: '640' } });

    expect((widthInput as HTMLInputElement).value).toBe('640');
    expect(heightInput.value).toBe('360');
    expect(screen.getByText(/Rendered:/)).toBeInTheDocument();
  });

  it('defaults color mode to normals when normals exist and colors do not', async () => {
    const user = userEvent.setup();
    render(<App />);

    const fileInput = screen.getByLabelText('Mesh File');
    const file = new File([NORMALS_FILE_CONTENT], 'normals.vtx', { type: 'text/plain' });
    await user.upload(fileInput, file);

    expect(screen.getByRole('combobox', { name: 'Color Mode' })).toHaveTextContent('normals-as-color');
  });

  it('disables face index labels when mesh is non-indexed', async () => {
    const user = userEvent.setup();
    render(<App />);

    const fileInput = screen.getByLabelText('Mesh File');
    const file = new File([VALID_FILE_CONTENT], 'points.vtx', { type: 'text/plain' });
    await user.upload(fileInput, file);

    expect(screen.getByRole('button', { name: 'Show face indices' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Show vertex indices' })).toBeEnabled();
  });

  it('defaults color mode to per-vertex when both colors and normals exist', async () => {
    const user = userEvent.setup();
    render(<App />);

    const fileInput = screen.getByLabelText('Mesh File');
    const file = new File([COLOR_AND_NORMALS_FILE_CONTENT], 'colors-and-normals.vtx', { type: 'text/plain' });
    await user.upload(fileInput, file);

    expect(screen.getByRole('combobox', { name: 'Color Mode' })).toHaveTextContent('per-vertex');
  });

  it('enables solid color controls only in solid mode', async () => {
    const user = userEvent.setup();
    render(<App />);

    const fileInput = screen.getByLabelText('Mesh File');
    const file = new File([COLOR_AND_NORMALS_FILE_CONTENT], 'colors-and-normals.vtx', { type: 'text/plain' });
    await user.upload(fileInput, file);

    const solidColorPreset = screen.getByRole('combobox', { name: 'Solid Color' });
    const solidColorPicker = screen.getByLabelText('Solid Color Picker');
    expect(solidColorPreset).toBeDisabled();
    expect(solidColorPicker).toBeDisabled();

    await user.click(screen.getByRole('combobox', { name: 'Color Mode' }));
    await user.click(screen.getByRole('option', { name: 'solid' }));

    expect(screen.getByRole('combobox', { name: 'Solid Color' })).toBeEnabled();
    expect(screen.getByLabelText('Solid Color Picker')).toBeEnabled();
  });
});
