export class RelayMessagePolicy {
  constructor(client, { messageRateWindowMs, maxMessagesPerWindow, maxTrackedMessageSenders }) {
    this.client = client;
    this.messageRateWindowMs = messageRateWindowMs;
    this.maxMessagesPerWindow = maxMessagesPerWindow;
    this.maxTrackedMessageSenders = maxTrackedMessageSenders;
    this.messageRateLimits = new Map();
  }

  allowIncomingMessage(sender) {
    const key = sender || 'unattributed';
    const now = Date.now();
    let bucket = this.messageRateLimits.get(key);
    if (!bucket || now - bucket.startedAt >= this.messageRateWindowMs) {
      bucket = { startedAt: now, count: 0 };
    }
    if (bucket.count >= this.maxMessagesPerWindow) return false;
    bucket.count += 1;
    this.messageRateLimits.set(key, bucket);
    if (this.messageRateLimits.size > this.maxTrackedMessageSenders) {
      this.messageRateLimits.delete(this.messageRateLimits.keys().next().value);
    }
    return true;
  }

  shouldAcceptState(data) {
    const client = this.client;
    if (!client.state || !data.sender) return true;
    const incomingServerRevision = data.state?.serverRevision;
    const currentServerRevision = client.state.serverRevision;
    if (!Number.isSafeInteger(currentServerRevision)) return true;
    return Number.isSafeInteger(incomingServerRevision) && incomingServerRevision >= currentServerRevision;
  }

  clear() {
    this.messageRateLimits.clear();
  }
}
