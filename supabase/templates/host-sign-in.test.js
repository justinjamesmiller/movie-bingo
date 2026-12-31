import { readFileSync } from 'node:fs';

describe('host sign-in email', () => {
  const config = readFileSync('supabase/config.toml', 'utf8');

  it.each(['confirmation', 'magic_link'])('provides a working link for %s emails', (type) => {
    const section = config.match(new RegExp(`^\\[auth\\.email\\.template\\.${type}\\]\\s*([^[]+)`, 'm'))?.[1];
    const path = section?.match(/^content_path = "([^"]+)"$/m)?.[1];
    expect(path).toBeTruthy();

    const template = readFileSync(path, 'utf8');
    const url = 'https://example.com/verify?token=example&type=email';
    expect(template).toContain('{{ .Token }}');
    const html = template
      .replaceAll('{{ .ConfirmationURL }}', url.replaceAll('&', '&amp;'))
      .replaceAll('{{ .Token }}', '123456');
    const email = new DOMParser().parseFromString(html, 'text/html');
    const links = [...email.querySelectorAll('a')];

    expect(links).toHaveLength(2);
    expect(links.every((link) => link.href === url)).toBe(true);
    expect(links[0].textContent.trim()).toBe('Sign in to Movie Bingo');
    expect(email.body.textContent).toMatch(/same browser and profile.*reuse any host verification/s);
    expect(email.body.textContent).toMatch(/another browser or device.*verify again before hosting/s);
    expect(email.body.textContent).toContain('123456');
    expect(email.body.textContent).toMatch(
      /installed app.*paste the code into Email sign-in\s+code.*Sign in with code/s,
    );
  });
});
