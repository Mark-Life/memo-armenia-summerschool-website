import { defineConfig } from 'astro/config';
import type { AstroIntegration } from 'astro';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import mdx from '@astrojs/mdx';
import { satteri } from '@astrojs/markdown-satteri';
import { contentDir, isPreview, previewDirs, siteDir } from './src/lib/build-env.ts';
import { voices } from './src/lib/voices.ts';
import { minifyInlineScripts } from './src/lib/inline-scripts.ts';

const htmlFiles = async (dir: string): Promise<string[]> => {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = await Promise.all(entries.map((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? htmlFiles(path) : Promise.resolve(path.endsWith('.html') ? [path] : []);
  }));
  return files.flat();
};

const inlineScripts: AstroIntegration = {
  name: 'minify-inline-scripts',
  hooks: {
    'astro:build:done': async ({ dir }) => {
      for (const file of await htmlFiles(fileURLToPath(dir))) {
        const html = await readFile(file, 'utf8');
        const next = minifyInlineScripts(html);
        if (next !== html) await writeFile(file, next);
      }
    },
  },
};

const preview = isPreview();
const dirs = preview ? previewDirs() : undefined;

export default defineConfig({
  site: 'https://murlexander.github.io',
  base: '/memo-armenia-summerschool-website/',
  trailingSlash: 'always',
  output: 'static',
  build: { format: 'directory' },
  ...(dirs ? { outDir: dirs.outDir, cacheDir: dirs.cacheDir } : {}),
  // The longread's quotations become blocks of their own (src/lib/voices.ts). MDX takes the same processor.
  markdown: { processor: satteri({ hastPlugins: [voices] }) },
  integrations: [mdx(), inlineScripts],
  devToolbar: { enabled: false },
  vite: {
    server: {
      // Content may live outside the project (SITE_CONTENT_DIR).
      fs: { allow: [siteDir, contentDir()] },
    },
  },
});
