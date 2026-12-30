let pending;

// The library is imported on demand so the home screen doesn't wait for it.
export async function getSupabaseClient() {
  if (!pending) {
    const url = import.meta.env.VITE_SUPABASE_URL;
    const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
    if (!url || !key) throw new Error('Missing Supabase configuration. See the setup instructions in README.');
    pending = import('@supabase/supabase-js')
      .then(({ createClient }) => createClient(url, key))
      .catch((error) => {
        pending = null;
        throw error;
      });
  }
  return pending;
}
