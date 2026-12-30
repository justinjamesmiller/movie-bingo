import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import HostCaptchaModal from './HostCaptchaModal.jsx';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('host CAPTCHA modal', () => {
  it('reports a blocked widget script and permits a fresh manual load', async () => {
    vi.stubEnv('VITE_TURNSTILE_SITE_KEY', 'test-site-key');
    const { unmount } = render(<HostCaptchaModal onSubmit={vi.fn()} onClose={vi.fn()} />);
    const blocked = document.querySelector('script[src*="challenges.cloudflare.com"]');
    fireEvent.error(blocked);
    expect(await screen.findByRole('alert')).toHaveTextContent('content blocker');
    expect(document.querySelector('script[src*="challenges.cloudflare.com"]')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    const script = document.querySelector('script[src*="challenges.cloudflare.com"]');
    const api = { render: vi.fn().mockReturnValue('widget'), remove: vi.fn() };
    vi.stubGlobal('turnstile', api);
    fireEvent.load(script);
    await waitFor(() => expect(api.render).toHaveBeenCalledOnce());
    unmount();
    script.remove();
  });

  it('submits a token, reports failure, and retries the widget only on request', async () => {
    const api = { render: vi.fn().mockReturnValue('widget'), reset: vi.fn(), remove: vi.fn() };
    vi.stubGlobal('turnstile', api);
    vi.stubEnv('VITE_TURNSTILE_SITE_KEY', 'test-site-key');
    const onSubmit = vi.fn().mockRejectedValue(new Error('Verification expired'));
    const { unmount } = render(<HostCaptchaModal onSubmit={onSubmit} onClose={vi.fn()} />);
    await waitFor(() => expect(api.render).toHaveBeenCalledOnce());
    const config = api.render.mock.calls[0][1];
    expect(config).toMatchObject({ sitekey: 'test-site-key', action: 'host' });
    await act(async () => config.callback('captcha-token'));
    expect(onSubmit).toHaveBeenCalledWith('captcha-token');
    expect(screen.getByRole('alert')).toHaveTextContent('Verification expired');
    expect(api.reset).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(api.render).toHaveBeenCalledTimes(2));
    unmount();
    expect(api.remove).toHaveBeenCalledWith('widget');
  });

  it('shows missing configuration and allows cancelling instead of silently permitting hosting', () => {
    vi.stubEnv('VITE_TURNSTILE_SITE_KEY', '');
    const onClose = vi.fn();
    render(<HostCaptchaModal onSubmit={vi.fn()} onClose={onClose} />);
    expect(screen.getByRole('alert')).toHaveTextContent('not configured');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalledOnce();
  });
});
