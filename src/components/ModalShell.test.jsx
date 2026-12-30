import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import ModalShell from './ModalShell.jsx';

describe('ModalShell accessibility', () => {
  it('names and focuses the dialog without opening an input keyboard, then restores its opener', () => {
    const opener = document.createElement('button');
    document.body.append(opener);
    opener.focus();
    try {
      const { unmount } = render(
        <ModalShell onClose={vi.fn()}>
          <h3>Confirm changes</h3>
          <input aria-label="Name" />
          <button>Confirm</button>
        </ModalShell>,
      );
      expect(screen.getByRole('dialog', { name: 'Confirm changes' })).toHaveFocus();
      unmount();
      expect(opener).toHaveFocus();
    } finally {
      opener.remove();
    }
  });

  it('preserves explicit autofocus and an existing named inner dialog', () => {
    const { rerender } = render(
      <ModalShell onClose={vi.fn()}>
        <div role="dialog" aria-label="Player boards" aria-modal="true">
          <input aria-label="Name" autoFocus />
        </div>
      </ModalShell>,
    );
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(screen.getByRole('textbox', { name: 'Name' })).toHaveFocus();
    rerender(
      <ModalShell onClose={vi.fn()}>
        <div role="dialog" aria-label="Player boards" aria-modal="true">
          <button>Close</button>
        </div>
      </ModalShell>,
    );
    const outside = document.createElement('button');
    document.body.append(outside);
    try {
      outside.focus();
      expect(screen.getByRole('dialog', { name: 'Player boards' })).toHaveFocus();
    } finally {
      outside.remove();
    }
  });

  it('returns focus to the game menu if the original menu action was removed', () => {
    const menu = document.createElement('button');
    menu.dataset.tutorial = 'menu';
    const opener = document.createElement('button');
    document.body.append(menu, opener);
    opener.focus();
    try {
      const { unmount } = render(
        <ModalShell onClose={vi.fn()}>
          <h3>Game stats</h3>
          <button>Close</button>
        </ModalShell>,
      );
      opener.remove();
      unmount();
      expect(menu).toHaveFocus();
    } finally {
      menu.remove();
      opener.remove();
    }
  });

  it('wraps Tab in both directions and excludes disabled, hidden, and collapsed content', () => {
    render(
      <ModalShell onClose={vi.fn()}>
        <h3>Options</h3>
        <button disabled>Disabled</button>
        <div style={{ display: 'none' }}>
          <button>Hidden</button>
        </div>
        <button>First</button>
        <details>
          <summary>More</summary>
          <button>Collapsed</button>
        </details>
        <button>Last</button>
      </ModalShell>,
    );
    fireEvent.keyDown(document.activeElement, { key: 'Tab' });
    expect(screen.getByRole('button', { name: 'First' })).toHaveFocus();
    fireEvent.keyDown(document.activeElement, { key: 'Tab', shiftKey: true });
    expect(screen.getByRole('button', { name: 'Last' })).toHaveFocus();
    fireEvent.keyDown(document.activeElement, { key: 'Tab' });
    expect(screen.getByRole('button', { name: 'First' })).toHaveFocus();
    screen.getByText('More').focus();
    fireEvent.keyDown(document.activeElement, { key: 'Tab', shiftKey: true });
    expect(screen.getByText('More')).toHaveFocus();
  });

  it('keeps focus inside a dialog with no controls and respects non-dismissible dialogs', () => {
    const onClose = vi.fn();
    const { rerender } = render(
      <ModalShell onClose={onClose}>
        <p>Working</p>
      </ModalShell>,
    );
    const dialog = screen.getByRole('dialog');
    fireEvent.keyDown(dialog, { key: 'Tab' });
    expect(dialog).toHaveFocus();
    const outside = document.createElement('button');
    document.body.append(outside);
    try {
      outside.focus();
      expect(dialog).toHaveFocus();
      rerender(
        <ModalShell>
          <p>Working</p>
        </ModalShell>,
      );
      fireEvent.keyDown(dialog, { key: 'Escape' });
      expect(onClose).not.toHaveBeenCalled();
    } finally {
      outside.remove();
    }
  });

  it('closes only the top dialog and restores focus to the underlying dialog', () => {
    const lowerClose = vi.fn();
    const upperClose = vi.fn();
    const lower = (
      <ModalShell onClose={lowerClose}>
        <h3>Lower</h3>
        <button>Lower action</button>
      </ModalShell>
    );
    const { rerender } = render(lower);
    screen.getByRole('button', { name: 'Lower action' }).focus();
    rerender(
      <>
        {lower}
        <ModalShell onClose={upperClose}>
          <h3>Upper</h3>
          <button>Upper action</button>
        </ModalShell>
      </>,
    );
    fireEvent.keyDown(document.activeElement, { key: 'Escape' });
    expect(upperClose).toHaveBeenCalledTimes(1);
    expect(lowerClose).not.toHaveBeenCalled();
    rerender(<>{lower}</>);
    expect(screen.getByRole('button', { name: 'Lower action' })).toHaveFocus();
  });

  it('leaves Escape handled by child controls alone', () => {
    const onClose = vi.fn();
    render(
      <ModalShell onClose={onClose}>
        <input aria-label="Search" onKeyDown={(event) => event.preventDefault()} />
      </ModalShell>,
    );
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
  });
});
