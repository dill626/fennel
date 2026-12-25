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

/** 站点日期按北京时间显示/比较。文章 date 带时区时也能显示正确的日期。 */
export const SITE_TIME_ZONE = 'Asia/Shanghai';

const dateFormatter = new Intl.DateTimeFormat('zh-CN', {
  year: 'numeric',
  month: 'long',
  day: 'numeric',
  timeZone: SITE_TIME_ZONE,
});
const shortDateFormatter = new Intl.DateTimeFormat('zh-CN', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  timeZone: SITE_TIME_ZONE,
});
const monthFormatter = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  timeZone: SITE_TIME_ZONE,
});
const dayFormatter = new Intl.DateTimeFormat('en-US', {
  day: '2-digit',
  timeZone: SITE_TIME_ZONE,
});
const isoDateFormatter = new Intl.DateTimeFormat('en-CA', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  timeZone: SITE_TIME_ZONE,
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
  return dayFormatter.format(date);
}

/** DEC */
export function formatMonth(date: Date): string {
  return monthFormatter.format(date).toUpperCase();
}

/** 2026-12-20，用于 <time datetime> */
export function isoDate(date: Date): string {
  return isoDateFormatter.format(date);
}
