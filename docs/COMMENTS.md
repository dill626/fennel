# 评论（giscus + GitHub Discussions）

站点评论用 [giscus](https://giscus.app/)，评论保存在本仓库的 **GitHub Discussions** 里。

- 免费，不需要自己部署服务器、数据库，也不需要腾讯云/Vercel 额度。
- 读者需要 **用 GitHub 账号登录** 后才能评论、回复或点赞。
- 不需要任何环境变量或仓库变量；配置都写在 `src/components/GiscusComments.astro` 里。

## 当前配置

| 项目 | 值 |
| --- | --- |
| 仓库 | `dill626/fennel` |
| Discussion 分类 | `Announcements` |
| 映射方式 | `specific`，term 是稳定的文章路径（例如 `fanfic/hanahaki`、`life/hello-world`、`guestbook`） |
| 语言 | 简体中文 |
| 主题 | 茴香地暖色主题（随系统明暗切换，`public/giscus-theme.css`） |
| 加载 | 滚动到评论区附近才加载（`lazy`） |

`GiscusComments.astro` 里的 `repoId` 和 `categoryId` 来自 GitHub，不是秘密；换仓库或换分类时才需要改。

## 已经做过的 GitHub 设置

1. 仓库 **Settings → General → Features → Discussions** 已开启。
2. **giscus GitHub App** 已安装到 `dill626/fennel` 仓库（只授权这个仓库）。
3. giscus 使用仓库自带的 **Announcements** 分类。一般读者只能在已有讨论里回复，不能自己开新的 Discussion；giscus 会用 GitHub App 为每篇文章自动创建对应的讨论。

如果以后重新 fork 或换仓库，需要重新做这三步。在 [giscus.app](https://giscus.app/) 填入仓库后可以拿到新的 `repoId` 和 `categoryId`，然后更新 `src/components/GiscusComments.astro`。

## 评论存在哪里、怎么管理？

- 打开仓库的 **Discussions** 标签页，即可看到评论楼。每篇文章对应一个讨论，标题就是 giscus 的 term（如 `fanfic/hanahaki`）。
- 删除、编辑、锁定讨论、回复、举报等都在 GitHub Discussions 里操作，没有单独的评论后台。
- 文章路径不变，评论就在；如果修改文件名/网址 slug，会生成新的 Discussion，旧评论不会跟着走。
- giscus 没有「先审后展示」的评论队列；所有 GitHub 用户登录后发出的评论会直接显示在对应文章下。需要处理时直接在 Discussions 里删除或锁定。

## 读者看到什么

评论区默认在文章页（生活/同人详情）和留言板显示，首页、列表页、关于页不会加载 giscus。

读者未登录 GitHub 时，评论区会显示「用 GitHub 登录」按钮；登录并授权 giscus 后即可评论。评论框、回复、反应、排序等仍由 giscus 的 iframe 提供，但配色换成了和站点一致的暖色主题，跟随系统明暗切换。

> 国内访问提示：giscus 的脚本、iframe 和 GitHub 登录都依赖 GitHub，国内网络偶尔会慢或打不开。这是选择 GitHub 账号评论的代价；网站正文仍然在 GitHub Pages 上，不受评论区影响。如果打不开，可以刷新，或稍后再试。

## 评论区的配色

`public/giscus-theme.css` 是在 giscus 自带 `preferred_color_scheme` 主题上改的暖色版本：浅色用米白/暖棕，深色用站点的暖黑/陶土橙，和页面本身一致。`GiscusComments.astro` 把这个文件的绝对地址传给 giscus 的 `data-theme`。

站点样式还给 `.giscus` / `.giscus iframe` 按系统明暗锁定了 `color-scheme`，避免 Chrome 深色外观下 giscus 的透明区域和深色变量对不上、出现一块白底。想调色就改 `public/giscus-theme.css` 里的 `--color-*` 变量；改完后把 `GiscusComments.astro` 里主题地址的 `?v=1` 版本号加一，强制浏览器刷新缓存。

## 想换掉 giscus？

评论区集中在两个文件：

- `src/components/CommentSection.astro`：标题和提示文字
- `src/components/GiscusComments.astro`：giscus 的仓库、分类、映射、主题地址等设置
- `public/giscus-theme.css`：评论区的暖色明暗主题

文章页和留言板都通过 `CommentSection` 使用评论区，所以平时改这两处就够了。

## 相关文件

- `src/components/CommentSection.astro`
- `src/components/GiscusComments.astro`
- `src/styles/global.css`（`.comments` 和 `.giscus` 的少量样式）
