import { describe, expect, it, vi } from 'vitest';
import { broadcastMessages } from './broadcast.js';

describe('request-scoped broadcasts', () => {
  it('does not open a channel when there are no messages', async () => {
    const service = { channel: vi.fn(), removeChannel: vi.fn() };
    await broadcastMessages(service, 'ABCD', [], 'pserver');
    expect(service.channel).not.toHaveBeenCalled();
    expect(service.removeChannel).not.toHaveBeenCalled();
  });

  it('sends committed state before outcomes over HTTP on a private channel', async () => {
    const channel = { httpSend: vi.fn().mockResolvedValue({ success: true }) };
    const service = { channel: vi.fn().mockReturnValue(channel), removeChannel: vi.fn().mockResolvedValue('ok') };
    await broadcastMessages(service, 'ABCD', [{ t: 'state' }, { t: 'resolved' }], 'pserver');
    expect(service.channel).toHaveBeenCalledWith('bingo-ABCD', { config: { private: true } });
    expect(channel.httpSend.mock.calls.map(([event, payload]) => [event, payload.t, payload.sender])).toEqual([
      ['msg', 'state', 'pserver'],
      ['msg', 'resolved', 'pserver'],
    ]);
    expect(service.removeChannel).toHaveBeenCalledWith(channel);
  });

  it('cleans up failed sends and does not send later outcomes after a state delivery failure', async () => {
    const channel = { httpSend: vi.fn().mockRejectedValue(new Error('Request timeout')) };
    const service = { channel: () => channel, removeChannel: vi.fn().mockResolvedValue('ok') };
    await expect(broadcastMessages(service, 'ABCD', [{ t: 'state' }, { t: 'resolved' }], 'pserver')).rejects.toThrow(
      'Request timeout',
    );
    expect(channel.httpSend).toHaveBeenCalledTimes(1);
    expect(service.removeChannel).toHaveBeenCalledTimes(1);
  });
});
