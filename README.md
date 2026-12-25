# 茴香地

一个用 [Astro 7](https://astro.build/) 搭的个人小站：**生活** 和 **同人** 两个栏目，带评论、RSS、分享卡片和 GitHub Pages 自动部署。

线上地址：**https://dill626.github.io/fennel/** · 仓库：**https://github.com/dill626/fennel**

![首页预览](docs/preview-home.png)

> 现在站里有 1 篇生活《hello world》和 1 篇同人《穿越暴雨后》。以后在 `src/content/` 里直接增删文章即可，复制 `templates/` 里的模板最省事。

## 已经做好了什么

- 首页、生活列表、同人列表、文章详情、关于、留言板、404 页面
- 同人元信息：原作、CP、分级、内容警告、连载状态、字数、标签、AO3 链接
- 每篇文章下方和留言板里的 Waline 评论区（游客填昵称即可；配置方法见 [docs/COMMENTS.md](docs/COMMENTS.md)）
- RSS（`/rss.xml`）、sitemap（`/sitemap.xml`）、robots.txt、Open Graph / Twitter 分享卡片
- 手机适配、明暗两种配色
- GitHub Pages 自动部署；项目仓库、用户仓库、Organization 仓库都能自动适配路径（见 [docs/GITHUB.md](docs/GITHUB.md)）

## 本地跑起来

需要 Node 24（Astro 7 要求 Node ≥ 22.23.4）和 pnpm 11。

```powershell
pnpm install
pnpm dev       # http://localhost:4321
pnpm check     # 类型检查
pnpm build     # 生成 dist/
pnpm preview   # 预览构建结果
```

## 以后自己更新

**最省事：双击项目根目录的 `一键更新.cmd`。** 把改好的 `.md` 文章拖进去，右侧会出现真实页面的本地预览；确认后点“上传并发布”，工具会替你提交到 GitHub 并等 GitHub Actions 部署完成。第一次使用需要点一次“连接 GitHub”。

详细说明见 [docs/STUDIO.md](docs/STUDIO.md)。如果不想用工具，也可以手动预览、用 GitHub 网页或 GitHub Desktop 提交，步骤在 [docs/UPDATING.md](docs/UPDATING.md)。

## 改站名、笔名和简介

打开 `src/config.ts`：

- `title`：站名，同时决定页头印章和「关于」页大字的第一个字
- `latinTitle` / `tagline` / `intro` / `heroNote`：首页文案
- `author`、`about`：关于页的文字
- `socials`：X、微博、AO3 等链接，填进去就会出现在关于页
- `startYear`：版权年份的起始年

配色、字体和圆角在 `src/styles/global.css` 顶部的 `:root` 变量里（暗色配色在下面的 `@media (prefers-color-scheme: dark)` 里）。

分享图 `public/og.png` 是一张写死站名的图片。如果改了站名，可以手动换掉它，或者改 `scripts/generate-og.py` 里的文案后运行 `python scripts/generate-og.py` 重新生成（需要 Pillow）。

## 写文章

文章都是 Markdown 文件。`templates/` 里有两份可以直接复制的模板：

- `templates/life-post.md` → 复制到 `src/content/life/`
- `templates/fanfic-post.md` → 复制到 `src/content/fanfic/`

文件名会成为网址的一部分，建议用**小写英文 + 连字符**，例如 `my-winter-walk.md` → `/life/my-winter-walk/`。

### 生活文章

```markdown
---
title: "标题"
description: "一句话摘要，会出现在列表和分享卡片上。"
date: 2026-12-25
tags:
  - 日常
draft: false
---

正文从这里开始。
```

### 同人文章

```markdown
---
title: "标题"
description: "一句话简介（别剧透）"
date: 2026-12-25
fandom: "原作名"
pairing: "角色 A × 角色 B"
rating: "全年龄"
status: "已完结"       # 只能填：已完结 / 连载中
# wordCount 不用填：拖进更新工作台后会自动计算（和 Obsidian 状态栏同款）
tags: [HE, 短篇]
warnings: []          # 没有就留空；有就写 [轻微虐心, 角色死亡]
draft: false
# ao3Url: "https://archiveofourown.org/works/123456"
---

正文从这里开始。
```

- `warnings` 会以红色标签显示，也会出现在文章头部的信息卡里。
- `ao3Url` 如果取消注释，列表卡片和文章里会出现「AO3 ↗」链接。
- `draft: true` 的文章只在本机 `pnpm dev` 时可见，正式构建不会生成它的页面。
- 文件名可以用中文，但网址会被编码；推荐英文小写 + 连字符。
- `rating` 是自由文本。**不要把 R18 / 露骨性内容放进这个 GitHub 仓库**，GitHub Pages 不允许；这类作品请发在 AO3，然后在这里只放简介和链接。

### 配图

把图片放在 `src/assets/images/` 里，然后在正文里用**相对于当前 Markdown 文件**的路径引用，例如在 `src/content/life/` 的文章里写：

```markdown
![傍晚的云](../../assets/images/evening-sky.jpg)
```

Astro 会自动压缩图片、转成 WebP，并处理 GitHub Pages 的子路径。图片的 `alt` 文字请写一下，方便读屏软件。

## 评论

评论组件已经写好，但还需要一个 Waline 服务端。没配置时，页面会显示「评论区正在准备中」。

最短的路线：按 [Waline 快速上手](https://waline.js.org/guide/get-started/) 在 Vercel 上部署并接好 Neon 数据库，拿到形如 `https://xxx.vercel.app` 的地址，然后在 GitHub 仓库的
**Settings → Secrets and variables → Actions → Variables** 里新建变量 `WALINE_SERVER_URL`，值填这个地址，重新部署即可。

详细步骤、本地 `.env` 写法和国内访问提示见 [docs/COMMENTS.md](docs/COMMENTS.md)。

## 上线到 GitHub Pages

**不需要新的 GitHub 账号。** 同一个账号可以放多个仓库：旧的 Hexo 仓库不动，新建一个仓库放这个站即可。最省事的做法是仓库名叫 `qixidi` 之类的普通名字，网址会是 `https://<你的用户名>.github.io/<仓库名>/`；我们的配置会自动识别并处理这个子路径。

完整步骤、Organization 笔名站的用法、自定义域名、隐私设置和常见问题都在 [docs/GITHUB.md](docs/GITHUB.md)。

## 目录速览

```text
qixidi/
├─ .github/workflows/deploy.yml   GitHub Pages 自动部署
├─ public/                         favicon、og.png、.nojekyll
├─ scripts/generate-og.py         重新生成分享图（可选）
├─ 一键更新.cmd                   打开“更新工作台”（拖文章 → 预览 → 上传）
├─ preview.cmd                    一键本地预览
├─ tools/studio/                   更新工作台的本地服务与页面
├─ src/
│  ├─ config.ts                   站名、简介、关于页、社交链接
│  ├─ content.config.ts           文章字段校验规则
│  ├─ content/life/               生活文章（Markdown）
│  ├─ content/fanfic/             同人文章（Markdown）
│  ├─ assets/images/              文章配图
│  ├─ layouts/BaseLayout.astro    HTML 头、SEO、OG、页头页脚
│  ├─ components/                 评论、页头、页脚
│  ├─ pages/                      页面路由
│  ├─ styles/global.css           全站样式
│  └─ utils/site.ts               带 base 的链接、日期格式化
├─ templates/                     文章模板
└─ docs/                         评论与上线说明
```

新增站内链接时，请用 `withBase('life/')` 这样的形式，不要直接写 `/life/`；否则部署到 GitHub 项目仓库的子路径时会 404。
