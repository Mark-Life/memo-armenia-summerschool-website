import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const srcDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
type ScriptHash = `sha256-${string}`;

/** Hashes for Astro's raw `is:inline` scripts, which its built-in CSP tracking does not see. */
export function inlineScriptHashes(src: string = srcDir): ScriptHash[] {
  return readdirSync(src, { recursive: true, encoding: 'utf8' })
    .filter((name) => name.endsWith('.astro'))
    .flatMap((name) => [...readFileSync(path.join(src, name), 'utf8').matchAll(/<script\s+is:inline(?![^>]*\bset:html\b)[^>]*>([\s\S]*?)<\/script>/g)])
    .map(([, body]): ScriptHash => `sha256-${createHash('sha256').update(body).digest('base64')}`);
}
