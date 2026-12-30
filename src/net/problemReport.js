import { RelayApi } from './relayApi.js';
import { getSupabaseClient } from './supabaseClient.js';

// Works without a game client, so problems joining or reconnecting can be reported too.
export async function sendProblemReport(report) {
  const supabase = await getSupabaseClient();
  const api = new RelayApi(() => supabase);
  await api.ensureAuthenticated();
  const result = await api.request('report-problem', report, { timeout: 15000 });
  if (result?.sent !== true) throw new Error('Could not confirm delivery of your report.');
}
