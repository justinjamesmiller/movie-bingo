import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import ResetModal from './ResetModal.jsx';

vi.mock('./MovieLookup.jsx', () => ({
  default: ({ onFound, onMovieSelected }) => (
    <button
      type="button"
      onClick={() => {
        onFound(['comedy', 'romance'], []);
        onMovieSelected({ title: 'Test Movie' });
      }}
    >
      Use looked-up title
    </button>
  ),
}));

describe('ResetModal', () => {
  it('preserves custom pool sizes and lets the host choose a difficulty for the next watch', () => {
    const onConfirm = vi.fn();
    render(<ResetModal currentGenres={['horror']} currentTotalTropes={35} onConfirm={onConfirm} onCancel={vi.fn()} />);
    expect(screen.getByLabelText('Game difficulty')).toHaveValue('35');
    expect(screen.getByRole('option', { name: 'Custom — 35 tropes' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Total unique tropes in play')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Reset Game' }));
    expect(onConfirm.mock.calls[0][4]).toBe(35);
    fireEvent.change(screen.getByLabelText('Game difficulty'), { target: { value: '30' } });
    fireEvent.click(screen.getByRole('button', { name: 'Reset Game' }));
    expect(onConfirm.mock.calls[1][4]).toBe(30);
  });

  it('submits the selected reset settings', () => {
    const onConfirm = vi.fn();
    render(
      <ResetModal
        currentGenres={['horror']}
        currentSubgenreSelections={[]}
        currentFreeSpace={false}
        currentGeneralPercents={{ horror: 50 }}
        currentGenrePercents={{ horror: 100 }}
        currentSubgenrePercents={{}}
        currentTotalTropes={25}
        onConfirm={onConfirm}
        onCancel={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('checkbox', { name: 'Free center space' }));
    fireEvent.change(screen.getByLabelText('Game difficulty'), { target: { value: '40' } });
    fireEvent.click(screen.getByRole('button', { name: 'Reset Game' }));
    expect(onConfirm).toHaveBeenCalledWith(['horror'], [], true, { horror: 50 }, 40, [], { horror: 100 }, {}, null, {
      winPatterns: ['lines'],
      teams: null,
    });
  });

  it('lets reset sliders change the submitted genre ratios', () => {
    const onConfirm = vi.fn();
    render(
      <ResetModal
        currentGenres={['horror', 'comedy']}
        currentSubgenreSelections={[]}
        currentFreeSpace={false}
        currentGeneralPercents={{ horror: 50, comedy: 50 }}
        currentGenrePercents={{ horror: 40, comedy: 60 }}
        currentSubgenrePercents={{}}
        currentTotalTropes={25}
        onConfirm={onConfirm}
        onCancel={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByLabelText('Horror: 40%'), { target: { value: '70' } });
    fireEvent.click(screen.getByRole('button', { name: 'Reset Game' }));

    expect(onConfirm).toHaveBeenCalledWith(
      ['horror', 'comedy'],
      [],
      false,
      { horror: 50, comedy: 50 },
      25,
      [],
      { horror: 70, comedy: 30 },
      {},
      null,
      { winPatterns: ['lines'], teams: null },
    );
  });

  it('rebalances genre settings after changing the reset genre selection', () => {
    const onConfirm = vi.fn();
    render(
      <ResetModal
        currentGenres={['horror']}
        currentSubgenreSelections={[]}
        currentFreeSpace={false}
        currentGeneralPercents={{ horror: 50 }}
        currentGenrePercents={{ horror: 100 }}
        currentSubgenrePercents={{ horror: { general: 100 } }}
        currentTotalTropes={25}
        onConfirm={onConfirm}
        onCancel={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('checkbox', { name: 'Comedy' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reset Game' }));

    expect(onConfirm).toHaveBeenCalledWith(
      ['horror', 'comedy'],
      [],
      false,
      { horror: 50, comedy: 50 },
      25,
      [],
      { horror: 50, comedy: 50 },
      { horror: { general: 100 }, comedy: { general: 100 } },
      null,
      { winPatterns: ['lines'], teams: null },
    );
  });

  it('applies the genres from a looked-up title to the next watch', () => {
    const onConfirm = vi.fn();
    render(<ResetModal currentGenres={['horror']} onConfirm={onConfirm} onCancel={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: 'Use looked-up title' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reset Game' }));

    const [genres, , , generalPercents, , , genrePercents, , movie] = onConfirm.mock.calls[0];
    expect(genres).toEqual(['comedy', 'romance']);
    expect(generalPercents).toHaveProperty('romance');
    expect(genrePercents).toEqual({ comedy: 50, romance: 50 });
    expect(movie).toEqual({ title: 'Test Movie' });
  });

  it('cancels from the button or backdrop', () => {
    const onCancel = vi.fn();
    const { container } = render(
      <ResetModal
        currentGenres={['horror']}
        currentSubgenreSelections={[]}
        currentFreeSpace={false}
        currentGeneralPercents={{ horror: 50 }}
        currentGenrePercents={{ horror: 100 }}
        currentSubgenrePercents={{}}
        currentTotalTropes={25}
        onConfirm={vi.fn()}
        onCancel={onCancel}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.mouseDown(container.querySelector('.modal'));
    expect(onCancel).toHaveBeenCalledTimes(2);
  });
});
