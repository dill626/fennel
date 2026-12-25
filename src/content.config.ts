import { glob } from 'astro/loaders';
import { defineCollection } from 'astro:content';
import { z } from 'astro/zod';

const life = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/life' }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    date: z.coerce.date(),
    tags: z.array(z.string()).default([]),
    /** true 时只在本机开发时可见，不会进入正式构建 */
    draft: z.boolean().default(false),
  }),
});

const fanfic = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/fanfic' }),
  schema: z.object({
    title: z.string(),
    /** 列表卡片和文章头部的简介；请勿在这里剧透 */
    description: z.string(),
    date: z.coerce.date(),
    tags: z.array(z.string()).default([]),
    draft: z.boolean().default(false),
    /** 原作 / 圈子 */
    fandom: z.string(),
    /** CP，例如「角色 A × 角色 B」 */
    pairing: z.string(),
    /** 分级，例如 全年龄 / PG-13；R18 内容请发 AO3，不要放进本仓库 */
    rating: z.string().default('全年龄'),
    /** 内容警告，例如「轻微虐心」「角色死亡」；没有就留空数组 */
    warnings: z.array(z.string()).default([]),
    status: z.enum(['已完结', '连载中']).default('已完结'),
    /** 字数（数字，不要带单位） */
    wordCount: z.number().int().positive().optional(),
    /** 如果 AO3 上也有这篇，可以填链接，文章里会出现「去 AO3 阅读」 */
    ao3Url: z.url().optional(),
  }),
});

export const collections = { life, fanfic };
