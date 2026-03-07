import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../src/App';

const VALID_VTX_FILE = `!format vertex-ascii 1.0
!attribute vertex3
!primitive points
!end_header
0 0 0`;

const VALID_OBJ_FILE = `v 0 0 0
v 1 0 0
v 0 1 0
f 1 2 3`;

const VALID_INDEXED_VTX_FILE = `!format vertex-ascii 1.0
!attribute vertex3
!faces triangles
!end_header
0 0 0
0.8 0 0
0 0.8 0
!indices
0 1 2`;

const INVALID_INDEXED_VTX_FILE = `!format vertex-ascii 1.0
!attribute vertex3
!faces triangles
!end_header
0 0 0
0.8 0 0
0 0.8 0
!indices
0 1 9`;

const INVALID_GLTF_FILE = `{
  "asset": { "version": "2.0" }
}`;

describe('App integration', () => {
  it('loads VTX file and updates source indicator', async () => {
    const user = userEvent.setup();
    render(<App />);

    const fileInput = screen.getByLabelText('Mesh File');
    const file = new File([VALID_VTX_FILE], 'mesh.vtx', { type: 'text/plain' });
    await user.upload(fileInput, file);

    expect(screen.getByText('Source: VTX')).toBeInTheDocument();
    expect(screen.getByText(/Selected: mesh\.vtx/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Fit to mesh' })).not.toBeInTheDocument();
  });

  it('loads OBJ file and parses as OBJ', async () => {
    const user = userEvent.setup();
    render(<App />);

    const fileInput = screen.getByLabelText('Mesh File');
    const file = new File([VALID_OBJ_FILE], 'triangle.obj', { type: 'text/plain' });
    await user.upload(fileInput, file);

    expect(screen.getByText('Source: OBJ')).toBeInTheDocument();
    expect(screen.getByText(/Selected: triangle\.obj/)).toBeInTheDocument();
  });

  it('converts editor text between formats', async () => {
    const user = userEvent.setup();
    render(<App />);

    const fileInput = screen.getByLabelText('Mesh File');
    const file = new File([VALID_OBJ_FILE], 'triangle.obj', { type: 'text/plain' });
    await user.upload(fileInput, file);

    await user.click(screen.getByRole('combobox', { name: 'Convert Editor To' }));
    await user.click(screen.getByRole('option', { name: 'vtx' }));
    await user.click(screen.getByRole('button', { name: 'Convert' }));

    const editor = screen.getByLabelText('Editor');
    expect(editor.textContent ?? '').toContain('!format vertex-ascii 1.0');
  });

  it('applies option toggles to viewport and supports sidebar collapse', async () => {
    const user = userEvent.setup();
    render(<App />);

    const fileInput = screen.getByLabelText('Mesh File');
    const file = new File([VALID_INDEXED_VTX_FILE], 'mesh.vtx', { type: 'text/plain' });
    await user.upload(fileInput, file);

    const viewport = screen.getByTestId('mesh-viewport');

    await user.click(screen.getByRole('radio', { name: 'Projection Orthographic' }));
    await user.click(screen.getByRole('radio', { name: 'Culling Front' }));

    expect(viewport).toHaveAttribute('data-projection', 'orthographic');
    expect(viewport).toHaveAttribute('data-culling', 'front');

    await user.click(screen.getByRole('button', { name: 'Expand options sidebar' }));
    expect(screen.getByText('Projection')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Collapse options sidebar' }));
    expect(screen.queryByText('Projection')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Expand options sidebar' }));
    expect(screen.getByText('Projection')).toBeInTheDocument();
  });

  it('updates rotation from keyboard arrows', async () => {
    const user = userEvent.setup();
    render(<App />);

    const fileInput = screen.getByLabelText('Mesh File');
    const file = new File([VALID_VTX_FILE], 'mesh.vtx', { type: 'text/plain' });
    await user.upload(fileInput, file);

    const rotationYInput = document.getElementById('rotation-y') as HTMLInputElement;
    expect(rotationYInput.value).toBe('0');

    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(Number(rotationYInput.value)).toBeGreaterThan(0);
  });

  it('shows floating status panel on demand', async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(screen.queryByText('Status and Diagnostics')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Status' }));
    expect(screen.getByText('Status and Diagnostics')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Status' }));
    expect(screen.queryByText('Status and Diagnostics')).not.toBeInTheDocument();
  });

  it('jumps to source line from diagnostics with exact mapping', async () => {
    const user = userEvent.setup();
    render(<App />);

    const fileInput = screen.getByLabelText('Mesh File');
    const file = new File([INVALID_INDEXED_VTX_FILE], 'invalid.vtx', { type: 'text/plain' });
    await user.upload(fileInput, file);

    await user.click(screen.getByRole('button', { name: 'Status' }));
    const diagMessage = await screen.findByText(/Index out of range: 9/);
    const diagButton = diagMessage.closest('button');
    expect(diagButton).not.toBeNull();
    await user.click(diagButton as HTMLButtonElement);

    expect(screen.getByText(/Jumped to line 9 from diagnostic VTX-GEO-001\./)).toBeInTheDocument();
    const editor = screen.getByLabelText('Editor') as HTMLTextAreaElement;
    await waitFor(() => expect(editor.selectionStart).toBeGreaterThan(0));
  });

  it('marks diagnostic line jumps as approximate for glTF mapping', async () => {
    const user = userEvent.setup();
    render(<App />);

    const fileInput = screen.getByLabelText('Mesh File');
    const file = new File([INVALID_GLTF_FILE], 'invalid.gltf', { type: 'application/json' });
    await user.upload(fileInput, file);

    await user.click(screen.getByRole('button', { name: 'Status' }));
    const diagMessage = await screen.findByText(/glTF does not contain buffers\./);
    const diagButton = diagMessage.closest('button');
    expect(diagButton).not.toBeNull();
    await user.click(diagButton as HTMLButtonElement);

    expect(screen.getByText(/Jumped to line 1 from diagnostic VTX-HDR-001 \(approximate mapping\)\./)).toBeInTheDocument();
  });
});
