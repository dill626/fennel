import { getCollection } from 'astro:content';
import type { APIRoute } from 'astro';
import { absoluteUrl } from '../utils/site';

export const GET: APIRoute = async (context) => {
  const origin = context.site ?? new URL(context.url.origin);
  const isVisible = (data: { draft: boolean }) => import.meta.env.DEV || !data.draft;

  const life = (await getCollection('life')).filter((entry) => isVisible(entry.data));
  const fanfic = (await getCollection('fanfic')).filter((entry) => isVisible(entry.data));

  const paths = [
    { path: '', lastmod: undefined as string | undefined },
    { path: 'life/', lastmod: undefined as string | undefined },
    { path: 'fanfic/', lastmod: undefined as string | undefined },
    { path: 'about/', lastmod: undefined as string | undefined },
    { path: 'guestbook/', lastmod: undefined as string | undefined },
    ...life.map((entry) => ({
      path: `life/${entry.id}/`,
      lastmod: entry.data.date.toISOString().slice(0, 10),
    })),
    ...fanfic.map((entry) => ({
      path: `fanfic/${entry.id}/`,
      lastmod: entry.data.date.toISOString().slice(0, 10),
    })),
  ];

  const urls = paths
    .map(
      ({ path, lastmod }) =>
        `  <url>\n    <loc>${absoluteUrl(path, origin)}</loc>${
          lastmod ? `\n    <lastmod>${lastmod}</lastmod>` : ''
        }\n  </url>`,
    )
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;

  return new Response(xml, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
};
