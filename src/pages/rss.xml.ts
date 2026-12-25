import rss from '@astrojs/rss';
import { getCollection } from 'astro:content';
import type { APIRoute } from 'astro';
import { site } from '../config';
import { absoluteUrl } from '../utils/site';

export const GET: APIRoute = async (context) => {
  const origin = context.site ?? new URL(context.url.origin);
  const isVisible = (data: { draft: boolean }) => import.meta.env.DEV || !data.draft;

  const life = (await getCollection('life')).filter((entry) => isVisible(entry.data));
  const fanfic = (await getCollection('fanfic')).filter((entry) => isVisible(entry.data));

  const items = [
    ...life.map((entry) => ({
      title: entry.data.title,
      description: entry.data.description,
      pubDate: entry.data.date,
      link: absoluteUrl(`life/${entry.id}/`, origin),
      categories: entry.data.tags,
    })),
    ...fanfic.map((entry) => ({
      title: entry.data.title,
      description: entry.data.description,
      pubDate: entry.data.date,
      link: absoluteUrl(`fanfic/${entry.id}/`, origin),
      categories: [...entry.data.tags, entry.data.fandom].filter(Boolean),
    })),
  ].sort((a, b) => b.pubDate.valueOf() - a.pubDate.valueOf());

  return rss({
    title: site.title,
    description: site.description,
    site: absoluteUrl('', origin),
    items,
    customData: '<language>zh-CN</language>',
  });
};
