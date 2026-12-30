import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import CustomTropeModal from './CustomTropeModal.jsx';

describe('CustomTropeModal', () => {
  it('lets an in-game player add a trope unmarked without sending scene context', () => {
    const onSubmit = vi.fn();
    render(<CustomTropeModal tropePool={['Existing']} onSubmit={onSubmit} onCancel={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Trope description'), { target: { value: 'New trope' } });
    fireEvent.click(screen.getByText('Optional scene context'));
    fireEvent.change(screen.getByLabelText('Scene note'), { target: { value: 'A prior note' } });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Add without claiming it happened' }));
    expect(screen.getByText(/Existing boards won't change/)).toBeInTheDocument();
    expect(screen.queryByText('Optional scene context')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Submit for approval' }));
    expect(onSubmit).toHaveBeenCalledWith('New trope', undefined, undefined, true);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Add without claiming it happened' }));
    fireEvent.click(screen.getByRole('button', { name: 'Submit for approval' }));
    expect(onSubmit).toHaveBeenLastCalledWith('New trope', { note: 'A prior note', timestamp: '' });
  });

  it('rejects duplicate names for unmarked additions and preserves replacement selection semantics', () => {
    const onSubmit = vi.fn();
    render(<CustomTropeModal tropePool={['Existing']} onSubmit={onSubmit} onCancel={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Trope description'), { target: { value: 'Existing' } });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Add without claiming it happened' }));
    expect(screen.getByRole('button', { name: 'Submit for approval' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Trope description'), { target: { value: 'New trope' } });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Replace an existing trope' }));
    expect(screen.queryByRole('checkbox', { name: 'Add without claiming it happened' })).toBeNull();
    fireEvent.change(screen.getByLabelText('Trope to replace'), { target: { value: 'Existing' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit for approval' }));
    expect(onSubmit).toHaveBeenCalledWith('New trope', undefined, 'Existing');
  });

  it('explains unmarked lobby additions and validates new names', () => {
    const onSubmit = vi.fn();
    render(<CustomTropeModal started={false} tropePool={['Existing']} onSubmit={onSubmit} onCancel={vi.fn()} />);
    expect(screen.getByText(/Existing boards won't change/)).toBeInTheDocument();
    expect(screen.queryByText('Optional scene context')).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Trope description'), { target: { value: 'Existing' } });
    expect(screen.getByRole('button', { name: 'Submit for approval' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Trope description'), { target: { value: 'New lobby trope' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit for approval' }));
    expect(onSubmit).toHaveBeenCalledWith('New lobby trope');
  });

  it('submits an accepted pool-wide replacement with scene context, separately from an ordinary claim', () => {
    const onSubmit = vi.fn();
    render(
      <CustomTropeModal
        tropePool={['Other board trope', 'Another trope', 'FREE SPACE']}
        acceptedTropes={['Other board trope']}
        onSubmit={onSubmit}
        onCancel={vi.fn()}
      />,
    );
    fireEvent.change(screen.getByLabelText('Trope description'), { target: { value: '  Custom replacement  ' } });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Replace an existing trope' }));
    expect(screen.getByRole('button', { name: 'Submit for approval' })).toBeDisabled();
    expect(screen.getByRole('option', { name: 'Other board trope (accepted)' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'FREE SPACE' })).toBeNull();
    fireEvent.change(screen.getByLabelText('Trope to replace'), { target: { value: 'Other board trope' } });
    fireEvent.click(screen.getByText('Optional scene context'));
    fireEvent.change(screen.getByLabelText('Scene note'), { target: { value: '  The couch scene  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit for approval' }));
    expect(onSubmit).toHaveBeenCalledWith(
      'Custom replacement',
      { note: 'The couch scene', timestamp: '' },
      'Other board trope',
    );
    expect(screen.getByText(/bingos may be lost/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Replace an existing trope' }));
    fireEvent.click(screen.getByRole('button', { name: 'Submit for approval' }));
    expect(onSubmit).toHaveBeenLastCalledWith('Custom replacement', { note: 'The couch scene', timestamp: '' });
  });

  it('blocks duplicate names and a selected target that has disappeared', () => {
    const props = { tropePool: ['Old trope', 'Another trope'], onSubmit: vi.fn(), onCancel: vi.fn() };
    const { rerender } = render(<CustomTropeModal {...props} />);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Replace an existing trope' }));
    fireEvent.change(screen.getByLabelText('Trope to replace'), { target: { value: 'Old trope' } });
    fireEvent.change(screen.getByLabelText('Trope description'), { target: { value: 'Another trope' } });
    expect(screen.getByRole('button', { name: 'Submit for approval' })).toBeDisabled();
    expect(screen.getByRole('alert')).toHaveTextContent('not already in the game pool');
    fireEvent.change(screen.getByLabelText('Trope description'), { target: { value: 'New trope' } });
    rerender(<CustomTropeModal {...props} tropePool={['Another trope']} />);
    expect(screen.getByRole('alert')).toHaveTextContent('no longer in play');
    expect(screen.getByRole('button', { name: 'Submit for approval' })).toBeDisabled();
  });

  it('passes an unmarked replacement without optional scene context', () => {
    const onSubmit = vi.fn();
    render(<CustomTropeModal playerCount={1} tropePool={['Old trope']} onSubmit={onSubmit} onCancel={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Trope description'), { target: { value: 'New trope' } });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Replace an existing trope' }));
    fireEvent.change(screen.getByLabelText('Trope to replace'), { target: { value: 'Old trope' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
    expect(onSubmit).toHaveBeenCalledWith('New trope', undefined, 'Old trope');
    expect(screen.getByText(/Playing alone, this applies immediately/)).toBeInTheDocument();
  });

  it('ends editing before submitting a custom trope', () => {
    const onSubmit = vi.fn(() => document.activeElement);
    render(<CustomTropeModal onSubmit={onSubmit} onCancel={vi.fn()} />);
    const input = screen.getByLabelText('Trope description');
    fireEvent.change(input, { target: { value: 'Someone quotes the tagline' } });
    expect(input).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: 'Submit for approval' }));
    expect(onSubmit).toHaveBeenCalledWith('Someone quotes the tagline');
    expect(onSubmit.mock.results[0].value).not.toBe(input);
  });

  it('ends editing before backdrop dismissal', () => {
    const onCancel = vi.fn(() => document.activeElement);
    render(<CustomTropeModal onSubmit={vi.fn()} onCancel={onCancel} />);
    const input = screen.getByLabelText('Trope description');
    fireEvent.mouseDown(document.querySelector('.modal'));
    expect(onCancel).toHaveBeenCalledOnce();
    expect(onCancel.mock.results[0].value).not.toBe(input);
  });

  it('keeps editing for field taps and disabled submit buttons', () => {
    render(<CustomTropeModal onSubmit={vi.fn()} onCancel={vi.fn()} />);
    const input = screen.getByLabelText('Trope description');
    fireEvent.click(input);
    expect(input).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: 'Submit for approval' }));
    expect(input).toHaveFocus();
  });

  it('submits trimmed custom trope text', () => {
    const onSubmit = vi.fn();
    render(<CustomTropeModal onSubmit={onSubmit} onCancel={vi.fn()} />);

    fireEvent.change(screen.getByLabelText('Trope description'), {
      target: { value: '  Someone quotes the tagline  ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Submit for approval' }));

    expect(onSubmit).toHaveBeenCalledWith('Someone quotes the tagline');
  });

  it('disables submit for blank text and cancels from the backdrop', () => {
    const onCancel = vi.fn();
    render(<CustomTropeModal onSubmit={vi.fn()} onCancel={onCancel} />);

    expect(screen.getByRole('button', { name: 'Submit for approval' })).toBeDisabled();
    fireEvent.mouseDown(document.querySelector('.modal'));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('uses direct submission wording in a solo game', () => {
    render(<CustomTropeModal playerCount={1} onSubmit={vi.fn()} onCancel={vi.fn()} />);

    expect(screen.getByText(/added to the trope pool as having happened right away/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Submit' })).toBeDisabled();
  });
});
