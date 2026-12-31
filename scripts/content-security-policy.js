// Allow-list of what the published page may load or connect to. Add new outside services here.
export function contentSecurityPolicy(supabaseUrl) {
  const supabase = supabaseUrl ? new URL(supabaseUrl) : null;
  const directives = {
    'default-src': ["'self'"],
    'script-src': ["'self'", 'https://challenges.cloudflare.com'],
    'style-src': ["'self'", "'unsafe-inline'"],
    // Poster hosts vary by movie, so any HTTPS image is allowed.
    'img-src': ["'self'", 'data:', 'https:'],
    'connect-src': ["'self'", supabase?.origin, supabase?.origin.replace(/^http/, 'ws'), 'https://query.wikidata.org'],
    'frame-src': ['https://challenges.cloudflare.com'],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
  };
  return Object.entries(directives)
    .map(([name, sources]) => `${name} ${sources.filter(Boolean).join(' ')}`)
    .join('; ');
}

/** GitHub Pages cannot send headers, so builds carry the policy in a meta tag. Dev needs inline scripts. */
export function contentSecurityPolicyPlugin() {
  let supabaseUrl;
  return {
    name: 'content-security-policy',
    apply: 'build',
    configResolved(config) {
      supabaseUrl = config.env.VITE_SUPABASE_URL;
    },
    transformIndexHtml() {
      return [
        {
          tag: 'meta',
          attrs: { 'http-equiv': 'Content-Security-Policy', content: contentSecurityPolicy(supabaseUrl) },
          injectTo: 'head-prepend',
        },
      ];
    },
  };
}
