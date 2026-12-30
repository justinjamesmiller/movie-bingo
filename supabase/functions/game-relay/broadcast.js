export async function broadcastMessages(service, code, messages, sender) {
  if (!messages.length) return;
  const channel = service.channel(`bingo-${code}`, { config: { private: true } });
  try {
    // Sends over HTTP, avoiding a websocket connect and channel join on every request.
    for (const message of messages) {
      const result = await channel.httpSend('msg', { ...message, sender }, { timeout: 5000 });
      if (!result.success) throw new Error('Realtime relay rejected the message.');
    }
  } finally {
    await service.removeChannel(channel);
  }
}
