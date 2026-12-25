import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { formatDate, withBase } from '../utils/site';

export const prerender = true;

function markdownToText(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/^\s*\d+\.\s+/gm, '')
    .replace(/[>*_~]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export const GET: APIRoute = async () => {
  const visible = (draft: boolean) => import.meta.env.DEV || !draft;
  const life = (await getCollection('life')).filter((entry) => visible(entry.data.draft));
  const fanfic = (await getCollection('fanfic')).filter((entry) => visible(entry.data.draft));

  const docs = [
    ...life.map((entry) => ({
      section: 'life',
      sectionLabel: '生活',
      title: entry.data.title,
      description: entry.data.description,
      date: entry.data.date.toISOString(),
      dateLabel: formatDate(entry.data.date),
      tags: entry.data.tags,
      url: withBase(`life/${entry.id}/`),
      body: markdownToText(entry.body ?? ''),
    })),
    ...fanfic.map((entry) => ({
      section: 'fanfic',
      sectionLabel: '同人',
      title: entry.data.title,
      description: entry.data.description,
      date: entry.data.date.toISOString(),
      dateLabel: formatDate(entry.data.date),
      tags: entry.data.tags,
      fandom: entry.data.fandom,
      pairing: entry.data.pairing,
      url: withBase(`fanfic/${entry.id}/`),
      body: markdownToText(entry.body ?? ''),
    })),
  ].sort((a, b) => b.date.localeCompare(a.date));

  return new Response(JSON.stringify(docs), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
