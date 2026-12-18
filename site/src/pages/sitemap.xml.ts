import type { APIRoute } from 'astro';
import { absoluteUrl, href, projectPages } from '../lib/content.ts';
import { langs } from '../lib/ui.ts';

async function pagePaths() {
  const projects = await projectPages();
  return ['', 'found/', 'pokr-ayrum/', ...projects.map(({ slug }) => `found/${slug}/`)];
}

export const GET: APIRoute = async () => {
  const paths = await pagePaths();
  const locations = langs.flatMap((lang) => paths.map((path) => absoluteUrl(href(path, lang))));
  const body = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...locations.map((url) => `  <url><loc>${url}</loc></url>`),
    '</urlset>',
    '',
  ].join('\n');
  return new Response(body, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
