import { slug as githubSlug } from 'github-slugger';

/** 同人标签的网址片段；中文原样保留，英文转小写、空格变连字符。 */
export function fanficTagSlug(tag: string): string {
  return githubSlug(tag);
}

/** 不带站点 base 的同人标签页路径。 */
export function fanficTagPath(tag: string): string {
  return `fanfic/tags/${encodeURIComponent(fanficTagSlug(tag))}/`;
}
