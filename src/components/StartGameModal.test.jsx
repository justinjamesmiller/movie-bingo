import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import StartGameModal from './StartGameModal.jsx';

const host = { id: 'p1', name: 'Alice', connected: true };

function renderModal(players) {
  render(
    <StartGameModal players={players} myId="p1" wagerCount={2} maxWagers={5} onConfirm={vi.fn()} onCancel={vi.fn()} />,
  );
}

describe('StartGameModal', () => {
  it('lists who is not ready separately from who is disconnected', () => {
    renderModal([
      host,
      { id: 'p2', name: 'Bob', connected: true, ready: true },
      { id: 'p3', name: 'Cara', connected: true },
      { id: 'p4', name: 'Dev', connected: false },
    ]);
    expect(screen.getByText('Not ready yet: Cara')).toBeInTheDocument();
    expect(screen.getByText('Disconnected: Dev')).toBeInTheDocument();
  });

  it('asks a lone host whether anyone else is expected', () => {
    renderModal([host]);
    expect(screen.getByText(/You're the only player/)).toBeInTheDocument();
    expect(screen.queryByText(/Not ready yet|Disconnected:/)).toBeNull();
  });
});
