import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  available: vi.fn(),
  searchMovies: vi.fn(),
  getMovieDetails: vi.fn(),
  getSuggestedSubgenres: vi.fn(),
}));

vi.mock('../net/movieLookup.js', () => ({
  isMovieLookupAvailable: mocks.available,
  searchMovies: mocks.searchMovies,
  getMovieDetails: mocks.getMovieDetails,
}));

vi.mock('../net/wikidataLookup.js', () => ({ getSuggestedSubgenres: mocks.getSuggestedSubgenres }));

import MovieLookup from './MovieLookup.jsx';

describe('MovieLookup', () => {
  beforeEach(() => {
    mocks.available.mockReturnValue(true);
    mocks.searchMovies.mockReset();
    mocks.getMovieDetails.mockReset();
    mocks.getSuggestedSubgenres.mockReset();
  });

  it('stays hidden when movie lookup is not configured', () => {
    mocks.available.mockReturnValue(false);
    const { container } = render(<MovieLookup onFound={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('accepts a manual title without lookup and preserves the genre selection', () => {
    mocks.available.mockReturnValue(false);
    const onFound = vi.fn();
    const onMovieSelected = vi.fn();
    render(<MovieLookup onFound={onFound} onMovieSelected={onMovieSelected} allowManualTitle />);
    expect(screen.queryByRole('button', { name: 'Search' })).toBeNull();
    const button = screen.getByRole('button', { name: 'Use manual title' });
    expect(button).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Manual title'), { target: { value: '   ' } });
    expect(button).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Manual title'), { target: { value: '  Private screening  ' } });
    fireEvent.click(button);
    expect(onMovieSelected).toHaveBeenCalledWith({ title: 'Private screening', poster: null });
    expect(onFound).not.toHaveBeenCalled();
    expect(screen.getByText('Selected title: Private screening')).toBeInTheDocument();
  });

  it('shows a cancellable Wikidata retry and keeps the selected movie', async () => {
    const onMovieSelected = vi.fn();
    mocks.searchMovies.mockResolvedValue([
      { imdbID: 'tt1', title: 'Terrifier 3', year: '2024', type: 'movie', poster: null },
    ]);
    mocks.getMovieDetails.mockResolvedValue({
      title: 'Terrifier 3',
      genres: ['horror'],
      unmapped: [],
      plot: 'Christmas Eve',
    });
    let signal;
    mocks.getSuggestedSubgenres.mockImplementation((_id, _plot, options) => {
      signal = options.signal;
      options.onRetry();
      return new Promise((resolve) => {
        options.signal.addEventListener(
          'abort',
          () => {
            options.onFallback('cancelled');
            resolve([{ genre: 'holiday', subgenre: 'christmas' }]);
          },
          { once: true },
        );
      });
    });
    render(<MovieLookup onFound={vi.fn()} onMovieSelected={onMovieSelected} />);
    fireEvent.change(screen.getByLabelText(/Look up a movie/i), { target: { value: 'Terrifier 3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    fireEvent.click(await screen.findByRole('button', { name: /Terrifier 3/ }));
    expect(await screen.findByText(/Retrying sub-genre suggestions once/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel retry' }));
    await waitFor(() =>
      expect(onMovieSelected).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Terrifier 3',
          genres: ['horror', 'holiday'],
        }),
      ),
    );
    expect(signal.aborted).toBe(true);
    expect(screen.getByText(/Retry cancelled/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancel retry' })).toBeNull();
  });

  it('searches, selects a title, and applies compatible genre suggestions', async () => {
    const onFound = vi.fn();
    const onMovieSelected = vi.fn();
    mocks.searchMovies.mockResolvedValue([
      { imdbID: 'tt1', title: 'Example Show', year: '2024', type: 'series', poster: null },
    ]);
    mocks.getMovieDetails.mockResolvedValue({
      title: 'Example Show',
      year: '2024',
      type: 'series',
      poster: null,
      director: 'A Director',
      actors: 'An Actor',
      plot: 'A zombie outbreak reaches a city.',
      genres: ['horror'],
      unmapped: [],
    });
    mocks.getSuggestedSubgenres.mockResolvedValue([
      { genre: 'horror', subgenre: 'slasher' },
      { genre: 'comedy', subgenre: 'rom-com' },
      { genre: 'holiday', subgenre: 'christmas' },
    ]);
    render(<MovieLookup onFound={onFound} onMovieSelected={onMovieSelected} allowManualTitle />);

    fireEvent.change(screen.getByLabelText(/Look up a movie/i), { target: { value: 'Example' } });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    fireEvent.click(await screen.findByRole('button', { name: /Example Show/ }));

    expect(await screen.findByText(/Picked "Example Show"/)).toBeInTheDocument();
    await waitFor(() =>
      expect(mocks.getSuggestedSubgenres).toHaveBeenCalledWith(
        'tt1',
        'A zombie outbreak reaches a city.',
        expect.objectContaining({ signal: expect.any(AbortSignal), onRetry: expect.any(Function) }),
      ),
    );
    expect(onFound).toHaveBeenCalledWith(
      ['horror', 'holiday'],
      [
        { genre: 'horror', subgenre: 'slasher' },
        { genre: 'holiday', subgenre: 'christmas' },
      ],
    );
    expect(onMovieSelected).toHaveBeenCalledWith({
      title: 'Example Show',
      year: '2024',
      type: 'series',
      poster: null,
      director: 'A Director',
      actors: 'An Actor',
      genres: ['horror', 'holiday'],
      unmapped: [],
      imdbID: 'tt1',
      subgenreSelections: [
        { genre: 'horror', subgenre: 'slasher' },
        { genre: 'holiday', subgenre: 'christmas' },
      ],
    });
    expect(screen.getByText(/Slasher/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Search a different title' }));
    expect(screen.queryByText(/Picked "Example Show"/)).toBeNull();
    fireEvent.change(screen.getByLabelText('Manual title'), { target: { value: 'Private screening' } });
    fireEvent.click(screen.getByRole('button', { name: 'Use manual title' }));
    expect(onMovieSelected).toHaveBeenLastCalledWith({ title: 'Private screening', poster: null });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    fireEvent.click(await screen.findByRole('button', { name: /Example Show/ }));
    expect(await screen.findByText(/Picked "Example Show"/)).toBeInTheDocument();
    expect(screen.queryByText('Selected title: Private screening')).toBeNull();
    expect(screen.getByLabelText('Manual title')).toHaveValue('');
    fireEvent.change(screen.getByLabelText('Manual title'), { target: { value: 'Another screening' } });
    fireEvent.click(screen.getByRole('button', { name: 'Use manual title' }));
    expect(screen.queryByText(/Picked "Example Show"/)).toBeNull();
    expect(onMovieSelected).toHaveBeenLastCalledWith({ title: 'Another screening', poster: null });
  });

  it('displays all 50 results returned by IMDb search', async () => {
    mocks.searchMovies.mockResolvedValue(
      Array.from({ length: 50 }, (_, index) => ({
        imdbID: `tt${index}`,
        title: `Candidate ${index}`,
        year: '2024',
        type: 'movie',
        poster: null,
      })),
    );
    render(<MovieLookup onFound={vi.fn()} />);

    fireEvent.change(screen.getByLabelText(/Look up a movie/i), { target: { value: 'Candidate' } });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));

    expect(await screen.findAllByRole('button', { name: /Candidate \d+/ })).toHaveLength(50);
  });

  it('shows a loader while a search is in flight and hides it afterward', async () => {
    let resolveSearch;
    mocks.searchMovies.mockReturnValue(new Promise((resolve) => (resolveSearch = resolve)));
    render(<MovieLookup onFound={vi.fn()} />);

    fireEvent.change(screen.getByLabelText(/Look up a movie/i), { target: { value: 'Example' } });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));

    expect(screen.getByRole('status')).toHaveTextContent('Searching IMDb…');

    resolveSearch([]);
    await waitFor(() => expect(screen.queryByRole('status')).toBeNull());
  });

  it('shows a lookup error and allows another search', async () => {
    mocks.searchMovies.mockRejectedValue(new Error('Nothing found.'));
    const onMovieSelected = vi.fn();
    render(<MovieLookup onFound={vi.fn()} onMovieSelected={onMovieSelected} allowManualTitle />);

    const input = screen.getByLabelText(/Look up a movie/i);
    fireEvent.change(input, { target: { value: 'Unknown' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(await screen.findByText('Nothing found.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Search' })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    fireEvent.change(screen.getByLabelText('Manual title'), { target: { value: 'Unknown' } });
    fireEvent.click(screen.getByRole('button', { name: 'Use manual title' }));
    expect(onMovieSelected).toHaveBeenCalledWith({ title: 'Unknown', poster: null });
  });
});
