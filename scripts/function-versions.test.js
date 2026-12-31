// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Dependency update PRs change package.json only; Edge Functions pin their own copies.
describe('Edge Function dependency versions', () => {
  const { dependencies } = JSON.parse(readFileSync('package.json', 'utf8'));
  const sources = readdirSync('supabase/functions', { recursive: true })
    .filter((file) => /(\.js|deno\.json)$/.test(file) && !file.endsWith('.test.js'))
    .map((file) => readFileSync(`supabase/functions/${file}`, 'utf8'))
    .join('\n');

  it.each(['@supabase/supabase-js', 'zod'])('match package.json for %s', (name) => {
    const versions = [...sources.matchAll(new RegExp(`npm:${name}@([\\d.]+)`, 'g'))].map((match) => match[1]);
    expect(versions.length).toBeGreaterThan(0);
    expect(new Set(versions)).toEqual(new Set([dependencies[name]]));
  });
});
