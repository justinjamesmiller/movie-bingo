import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import ReportProblemModal from './ReportProblemModal.jsx';

describe('ReportProblemModal', () => {
  it('prevents duplicate sends and closing while delivery is pending', async () => {
    let finish;
    const onSubmit = vi.fn(() => new Promise((resolve) => (finish = resolve)));
    const onClose = vi.fn();
    render(<ReportProblemModal details={() => 'Online: yes'} onSubmit={onSubmit} onClose={onClose} />);
    expect(screen.getByText(/Your description, optional reply email/)).toHaveTextContent(
      /Discord, not to other players.*closing it discards the draft/,
    );
    fireEvent.change(screen.getByLabelText('What happened?'), { target: { value: 'Frozen' } });
    const send = screen.getByRole('button', { name: 'Send report' });
    fireEvent.click(send);
    fireEvent.click(send);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Close' })).toBeDisabled();
    finish();
    await screen.findByText('Report sent. Thank you!');
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('keeps the description for a retry after a failure and sends the previewed details', async () => {
    const onSubmit = vi.fn().mockRejectedValueOnce(new Error('Not delivered.')).mockResolvedValue();
    render(<ReportProblemModal details={() => 'Online: yes'} onSubmit={onSubmit} onClose={vi.fn()} />);
    const description = screen.getByLabelText('What happened?');
    const send = screen.getByRole('button', { name: 'Send report' });
    expect(send.disabled).toBe(true);

    fireEvent.change(description, { target: { value: ' It froze ' } });
    fireEvent.click(send);
    expect((await screen.findByRole('alert')).textContent).toContain('Not delivered.');
    expect(description.value).toBe(' It froze ');

    fireEvent.click(send);
    expect(await screen.findByText('Report sent. Thank you!')).toBeTruthy();
    expect(onSubmit).toHaveBeenLastCalledWith('It froze', '', 'Online: yes');
    expect(description.value).toBe('');
  });
});
