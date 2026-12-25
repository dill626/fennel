import type { APIRoute } from 'astro';
import { absoluteUrl } from '../utils/site';

export const GET: APIRoute = (context) => {
  const origin = context.site ?? new URL(context.url.origin);
  const body = [
    'User-agent: *',
    'Allow: /',
    '',
    `Sitemap: ${absoluteUrl('sitemap.xml', origin)}`,
    '',
  ].join('\n');

  return new Response(body, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
