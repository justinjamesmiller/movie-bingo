import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import TropeRecommendationModal from './TropeRecommendationModal.jsx';

describe('TropeRecommendationModal', () => {
  it('accepts name-only or free-form recommendations without requiring an email or changing the game', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<TropeRecommendationModal onSubmit={onSubmit} onClose={vi.fn()} />);
    expect(screen.getByText(/Trope names alone are enough/)).toBeInTheDocument();
    expect(screen.getByText(/genre\(s\), subgenre\(s\), an explanation, and an example/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Your trope recommendations'), {
      target: { value: 'Weird sound\nPerson disappears (horror/slasher): unexplained absence.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send recommendations' }));
    await screen.findByText('Recommendations sent for review. Thank you!');
    expect(onSubmit).toHaveBeenCalledWith(
      'Weird sound\nPerson disappears (horror/slasher): unexplained absence.',
      '',
      expect.any(String),
      1,
    );
    expect(screen.getByLabelText('Your trope recommendations')).toHaveValue('');
  });

  it('sends arbitrarily long text in bounded parts without splitting a Unicode character', async () => {
    const text = 'A'.repeat(3499) + '🎬' + 'B'.repeat(4000);
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<TropeRecommendationModal onSubmit={onSubmit} onClose={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Your trope recommendations'), { target: { value: text } });
    fireEvent.change(screen.getByLabelText('Reply email (optional)'), { target: { value: 'reply@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send recommendations' }));
    await screen.findByText('Recommendations sent for review. Thank you!');
    const calls = onSubmit.mock.calls;
    expect(calls).toHaveLength(3);
    expect(calls.map(([part]) => part).join('')).toBe(text);
    expect(calls[0][0]).toBe('A'.repeat(3499));
    expect(calls[1][0].startsWith('🎬')).toBe(true);
    expect(calls.every(([part]) => part.length <= 3500)).toBe(true);
    expect(calls.map(([, , , part]) => part)).toEqual([1, 2, 3]);
    expect(calls.every(([, email, id]) => email === 'reply@example.com' && id === calls[0][2])).toBe(true);
  });

  it('preserves unsent text after partial failure and retries only unacknowledged parts', async () => {
    const first = 'A'.repeat(3500);
    const remaining = 'More horror tropes: weird noise, missing person.';
    const onSubmit = vi
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('Discord unavailable'))
      .mockResolvedValueOnce(undefined);
    render(<TropeRecommendationModal onSubmit={onSubmit} onClose={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Your trope recommendations'), {
      target: { value: first + remaining },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send recommendations' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Discord unavailable');
    expect(screen.getByRole('alert')).toHaveTextContent('1 part(s) sent successfully.');
    expect(screen.getByLabelText('Your trope recommendations')).toHaveValue(remaining);
    expect(screen.queryByText('Recommendations sent for review. Thank you!')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Send recommendations' }));
    await screen.findByText('Recommendations sent for review. Thank you!');
    expect(onSubmit.mock.calls.map(([text]) => text)).toEqual([first, remaining, remaining]);
    expect(onSubmit.mock.calls.map(([, , , part]) => part)).toEqual([1, 2, 2]);
  });

  it('does not discard a submission while delivery is pending', async () => {
    let finish;
    const onSubmit = vi.fn(() => new Promise((resolve) => (finish = resolve)));
    const onClose = vi.fn();
    render(<TropeRecommendationModal onSubmit={onSubmit} onClose={onClose} />);
    fireEvent.change(screen.getByLabelText('Your trope recommendations'), { target: { value: 'New trope' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send recommendations' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
    expect(screen.getByRole('button', { name: 'Close' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Send recommendations' })).toBeDisabled();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
    finish();
    await screen.findByText('Recommendations sent for review. Thank you!');
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledOnce();
  });
});
