# 开启评论（Waline）

站点的评论组件已经接好：文章页和留言板都会寻找 `PUBLIC_WALINE_SERVER_URL`。没有配置时显示「评论区正在准备中」，不会报错。

评论系统用的是 [Waline](https://waline.js.org/)。它是「一个前端组件 + 一个你自己的小服务端」，数据存在你自己的数据库里，不依赖第三方评论平台。

## 1. 部署 Waline 服务端

推荐按 Waline 官方的 [快速上手](https://waline.js.org/guide/get-started/) 来做，走 Vercel：

1. 打开快速上手页面，点页面上的 **Deploy** 按钮，用 GitHub 登录 Vercel，按引导创建 Waline 项目
2. 在 Vercel 的 **Storage → Create Database** 里选 **Neon** 创建 PostgreSQL 数据库
3. 打开 Neon 的 **SQL Editor**，把官方 [`waline.pgsql`](https://github.com/walinejs/waline/blob/main/assets/waline.pgsql) 里的 SQL 粘进去并运行（创建表）
4. 回到 Vercel，在 **Deployments** 里点最新部署右侧的 **Redeploy**，让数据库配置生效
5. 等状态变成 **Ready**，点击 Visit，得到形如 `https://xxx.vercel.app` 的地址——这就是你的 `serverURL`

也可以用 Waline 支持的其他部署方式，例如 [Zeabur](https://waline.js.org/guide/deploy/zeabur.html)、[Cloudflare Workers](https://waline.js.org/guide/deploy/worker.html)、[独立部署（VPS）](https://waline.js.org/guide/deploy/vps.html)。这些服务的免费额度和可用地区会变，以官方文档为准。

> 国内访问提示：`*.vercel.app` 默认域名在大陆不保证能打开。先部署出来，用手机流量和微博内置浏览器测一下评论区；如果打不开，可以试试 Zeabur（中文界面，有免费额度和较短的默认域名），或者以后有域名时把域名绑到评论服务上。也可以在 `src/components/WalineComments.astro` 里把 `serverURL` 换掉。

## 2. 把地址告诉网站

### GitHub 部署（推荐）

在仓库的 **Settings → Secrets and variables → Actions → Variables** 里点 **New repository variable**：

| Name | Value |
| --- | --- |
| `WALINE_SERVER_URL` | `https://xxx.vercel.app`（末尾不要带 `/`） |

推送一次，或者在 **Actions** 页面重新运行 `Deploy to GitHub Pages`。工作流会把这个变量作为 `PUBLIC_WALINE_SERVER_URL` 传给构建。

### 本地预览

把 `.env.example` 复制成 `.env`，写上：

```dotenv
PUBLIC_WALINE_SERVER_URL=https://xxx.vercel.app
```

然后重新启动 `pnpm dev`。`.env` 已经在 `.gitignore` 里，不会被提交。

## 3. 管理员后台

部署好、第一次使用时，访问：

```text
<serverURL>/ui/register
```

**第一个注册的人会成为管理员。** 注册完之后可以在 `<serverURL>/ui/` 登录，管理评论、审核、删除、设置反垃圾等。官方说明在 [快速上手 · 评论管理](https://waline.js.org/guide/get-started/#评论管理-管理端)。

建议在后台打开 **评论审核** 和评论通知；尤其是同人页面，可以先审后展示，避免剧透和骚扰。站点前端目前的设置是：

- 游客无需注册 / 登录，填昵称就可以评论
- 昵称必填，邮箱选填
- 禁用了第三方登录、表情包搜索、图片上传和数学公式（减少外部请求，对国内访问更友好）
- 评论按最新排序

想改这些行为，编辑 `src/components/WalineComments.astro` 里的 `init({...})` 参数即可，参数含义见 [Waline 客户端属性](https://waline.js.org/reference/client/props.html)。

## 4. 评论存在哪里？换域名还在吗？

评论存在你的 Neon（或你选的其他）数据库里；前端传给 Waline 的 `path` 是固定的，例如 `life/hello-habitat`、`fanfic/after-the-rain`、`guestbook`。这些路径不包含域名，也不包含 GitHub Pages 的仓库路径，所以以后**换域名或换托管不会丢评论**。

注意：不要随便改文章的文件名或路径，否则 Waline 会把它当成一篇新文章，旧评论就对不上了。真要改名，可以在 Waline 后台或数据库里迁移对应的评论 `path`。

## 5. 不想用 Waline 了？

评论只集中在 `src/components/CommentSection.astro` 和 `src/components/WalineComments.astro` 两个文件里，文章页和留言板都已通过 `CommentSection` 使用它。换成 [Twikoo](https://twikoo.js.org/) 或 [giscus](https://giscus.app/) 只需要改这一处；用 giscus 的话，访客需要 GitHub 账号才能评论。
