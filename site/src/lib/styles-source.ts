import { readdirSync, readFileSync } from 'node:fs';

const dir = new URL('../styles/', import.meta.url);

/** Every stylesheet the site imports, global.css first so the token blocks stay at its top. */
export function readStyles(): string {
  const names = readdirSync(dir).map(String).filter((name) => name.endsWith('.css'));
  const ordered = ['global.css', ...names.filter((name) => name !== 'global.css').sort()];
  return ordered.map((name) => readFileSync(new URL(name, dir), 'utf8')).join('\n');
}
