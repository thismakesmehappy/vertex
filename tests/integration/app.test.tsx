import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../src/App';

const VALID_FILE_CONTENT = `!format vertex-ascii 1.0
!attribute vertex3
!primitive points
!end_header
0 0 0`;

describe('App integration scaffold', () => {
  it('keeps UI settings across reload', async () => {
    const user = userEvent.setup();
    render(<App />);

    const fileInput = screen.getByLabelText('Mesh File');
    const file = new File([VALID_FILE_CONTENT], 'mesh.vtx', { type: 'text/plain' });
    await user.upload(fileInput, file);

    const projection = screen.getByRole('combobox', { name: 'Projection' });
    await user.click(projection);
    await user.click(screen.getByRole('option', { name: 'orthographic' }));

    await user.click(screen.getByRole('button', { name: 'Reload' }));

    expect(screen.getByRole('combobox', { name: 'Projection' })).toHaveTextContent('orthographic');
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
  });
});
