// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { contentSecurityPolicy } from './content-security-policy.js';

describe('content security policy', () => {
  it('allows the configured Supabase project over HTTPS and Realtime, without opening scripts', () => {
    const policy = contentSecurityPolicy('https://project.supabase.co');
    expect(policy).toContain("connect-src 'self' https://project.supabase.co wss://project.supabase.co ");
    expect(policy).toContain("script-src 'self' https://challenges.cloudflare.com;");
  });

  it('stays valid when Supabase is not configured', () => {
    expect(contentSecurityPolicy(undefined)).toContain("connect-src 'self' https://query.wikidata.org;");
  });
});
