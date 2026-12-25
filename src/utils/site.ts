const rawBase = import.meta.env.BASE_URL || '/';
const base = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;

/** 把站点内路径加上 base（GitHub Pages 项目站会带 /仓库名/）。 */
export function withBase(path = ''): string {
  if (/^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i.test(path)) return path;
  return `${base}${path.replace(/^\/+/, '')}`;
}

/** 把站点内路径变成绝对地址，用于 canonical、RSS、OG 和 sitemap。 */
export function absoluteUrl(path: string, origin: URL | string): string {
  return new URL(withBase(path), origin).href;
}

const dateFormatter = new Intl.DateTimeFormat('zh-CN', {
  year: 'numeric',
  month: 'long',
  day: 'numeric',
  timeZone: 'UTC',
});
const shortDateFormatter = new Intl.DateTimeFormat('zh-CN', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  timeZone: 'UTC',
});
const monthFormatter = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  timeZone: 'UTC',
});

/** 2026年12月20日 */
export function formatDate(date: Date): string {
  return dateFormatter.format(date);
}

/** 2026.12.20 */
export function formatShortDate(date: Date): string {
  return shortDateFormatter.format(date).replace(/\//g, '.');
}

/** 20 */
export function formatDay(date: Date): string {
  return String(date.getUTCDate()).padStart(2, '0');
}

/** DEC */
export function formatMonth(date: Date): string {
  return monthFormatter.format(date).toUpperCase();
}

/** 2026-12-20，用于 <time datetime> */
export function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}
