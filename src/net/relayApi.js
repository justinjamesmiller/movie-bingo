import { getHostCaptchaReceipt } from '../utils/hostCaptchaReceipt.js';

export class RelayApi {
  constructor(getSupabase) {
    this.getSupabase = getSupabase;
  }

  async ensureAuthenticated() {
    const supabase = this.getSupabase();
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    let user = data?.session?.user;
    let session = data?.session;
    if (!user) {
      const result = await supabase.auth.signInAnonymously();
      if (result.error) throw result.error;
      user = result.data?.user;
      session = result.data?.session;
    }
    if (!user?.id) throw new Error('Could not establish a secure game identity.');
    if (session?.access_token) await supabase.realtime?.setAuth?.(session.access_token);
    return user.id;
  }

  async request(operation, values = {}, options = {}) {
    const receipt = operation === 'create' || operation === 'join' ? getHostCaptchaReceipt() : null;
    const { data, error } = await this.getSupabase().functions.invoke('game-relay', {
      body: { operation, ...(receipt && { hostCaptchaReceipt: receipt }), ...values },
      ...options,
    });
    if (error) {
      const failure = new Error((await getRelayErrorMessage(error)) || 'Could not reach the secure game relay.');
      failure.status = error.context?.status;
      failure.retryable = !error.context?.status || error.context.status >= 500;
      throw failure;
    }
    if (data?.error) throw new Error(data.error);
    return data;
  }
}

async function getRelayErrorMessage(error) {
  if (typeof error.context?.clone === 'function') {
    try {
      const body = await error.context.clone().json();
      if (typeof body?.error === 'string') return body.error;
      if (typeof body?.message === 'string') return body.message;
    } catch {
      // Fall back to the SDK error when the response body isn't JSON.
    }
  }
  return error.message;
}
