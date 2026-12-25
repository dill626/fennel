# 发布到 GitHub Pages

## 需要新的 GitHub 账号吗？

**不需要。** 一个 GitHub 账号可以放很多个仓库，旧的 Hexo 站继续留在那里，新站用新仓库就好。

### 方案 A：同一个账号 + 新仓库（推荐先用这个）

在你的 GitHub 账号下新建一个**公开**仓库，例如叫 `qixidi`。

- 网址：`https://<你的用户名>.github.io/qixidi/`
- 旧的 `https://<你的用户名>.github.io/` 和旧博客不受影响
- 工作流会自动读取仓库名，把 `base` 设为 `/qixidi/`，不需要改代码

### 方案 B：用一个免费的 GitHub Organization 当笔名

如果你想在网址里完全不出现自己的主 GitHub 用户名，或者想要一个更干净的笔名地址：

1. GitHub 右上角头像 → **Your organizations** → **New organization** → 选 **Free** 套餐
2. 名字用你的笔名，例如 `moonletters`
3. 新建公有仓库 `<org名>.github.io`，例如 `moonletters.github.io`
4. 把本站推到这个仓库

网址就是 `https://moonletters.github.io/`。配置同样会自动识别。

**不要为了同人站另外注册一个免费个人账号。** GitHub 服务条款规定一个人只能拥有一个免费个人账号；Organization 是同一账号下的另一个合法容器，适合用来隔离笔名。

### 方案 C：把旧的 `用户名.github.io` 让出来

只有在你已经和共用的朋友确认好、并且完全不要旧站时才考虑：先把旧仓库改名（例如改成 `old-hexo-archive`），再新建一个 `<用户名>.github.io` 仓库放新站。这样网址最干净，但旧链接会失效。**不是必须的，也不建议一开始就动它。**

## 第一次上线（约 5 分钟）

### 1. 建仓库

在 GitHub 新建一个**公开**仓库（例如 `qixidi`）。不要勾选 “Add a README file”，保持空仓库更省事。

免费账号的 GitHub Pages 要求仓库是公开的（私有仓库的 Pages 需要付费套餐）。

### 2. 把本站推上去

在 `qixidi/` 这个目录里（需要本机装了 Git）：

```powershell
git init -b main
git add .
git commit -m "Initial site"
git remote add origin https://github.com/<你的用户名>/<仓库名>.git
git push -u origin main
```

如果没装 Git，可以用 [GitHub Desktop](https://desktop.github.com/) 添加本地仓库并发布，或者在 GitHub 仓库页面用 **Add file → Upload files** 上传（上传前不要带上 `node_modules/`、`dist/`、`.astro/`）。

### 3. 打开 GitHub Pages

进入仓库的 **Settings → Pages → Build and deployment**，把 **Source** 设为 **GitHub Actions**。

### 4. 等部署完成

推送到 `main` 后，仓库的 **Actions** 标签页会自动运行 `Deploy to GitHub Pages`。等它变成绿色，点开这次运行里的部署链接，或者打开：

```text
https://<你的用户名>.github.io/<仓库名>/
```

第一次可能需要等一两分钟。以后每次 `git push` 到 `main` 都会自动重新发布；也可以在 Actions 页面手动点 **Run workflow**。

## 加评论服务地址

评论需要先部署 Waline，详见 [COMMENTS.md](COMMENTS.md)。拿到服务端地址后：

1. 仓库 **Settings → Secrets and variables → Actions**
2. 切到 **Variables** 标签（不是 Secrets，因为评论服务地址会出现在网页源码里，不是秘密）
3. 点 **New repository variable**
4. Name 填 `WALINE_SERVER_URL`，Value 填 `https://你的-waline-地址.vercel.app`（末尾不要带 `/`）
5. 到 **Actions** 里重新运行部署，或者随便推一个小改动

工作流会自动把这个变量转换成构建时的 `PUBLIC_WALINE_SERVER_URL`。没设置时，网站也能正常发布，只是评论区显示「评论区正在准备中」。

## 以后买域名

域名现在不用买，以后随时可以加，不用重做网站：

1. 在域名商那里买一个域名，在 **Settings → Pages → Custom domain** 填入并保存
2. 按 GitHub 的提示在域名商处添加 DNS 记录（`CNAME` 指向 `<你的用户名>.github.io`，或 `A` 记录指向 GitHub Pages 的 IP）
3. 在仓库 **Settings → Secrets and variables → Actions → Variables** 里加两个变量：
   - `SITE_URL` = `https://你的域名`
   - `BASE_PATH` = `/`
4. 重新运行部署

不设这两个变量也能绑域名，但 canonical、RSS、sitemap 里的绝对地址还会指向 `github.io`。设好后它们才会变成新域名。GitHub Pages 通常会自动创建 `CNAME` 文件；如果没创建，在 `public/` 里加一个内容为域名（不带 `https://`）的 `CNAME` 文件也可以。

## 隐私和内容上的注意事项

- **免费版 Pages 要求仓库公开**，所以 Markdown 源文件、提交历史都是公开的。草稿、私人笔记、不想公开的内容不要提交进仓库。
- GitHub 的 **Settings → Emails** 里勾选 **Keep my email addresses private**；提交时使用 GitHub 提供的 `noreply` 邮箱，不要用真实工作邮箱。
- 用笔名做站的话：仓库名、GitHub 显示名、头像、个人简介、社交链接都不要填真实姓名、公司、学校。用 Organization 比用个人账号更容易保持中性。
- **GitHub Pages 不允许露骨性内容**，也不允许违法、暴力威胁等内容。R18 同人请放 AO3；这里放简介和链接。
- GitHub Pages 的软限制：站点 ≤ 1 GB，月流量约 100 GB。纯文字 + 压缩图片远远够用；不要拿它存视频、大图包。
- GitHub Pages 在国内部分网络、地区可能不稳定。请一定用手机流量和微博内置浏览器实测。如果主要读者在微博且打不开，再考虑换托管；那种时候买一个域名会更值，因为换托管时原链接可以继续用。

## 常见问题

**Actions 在 configure-pages 这一步报错？**  
先确认 **Settings → Pages → Source** 已经选了 **GitHub Actions**，再重新运行。

**打开 `https://<用户名>.github.io/` 看到的还是旧 Hexo？**  
新站如果是项目仓库，地址在 `/仓库名/` 下面。旧站继续占着根地址是正常的。

**文章能打开，但 CSS 或图片 404？**  
确认仓库名读对了，别手动设置错误的 `BASE_PATH`。项目仓库的 `base` 应该是 `/<仓库名>/`，用户站 / Organization 站 / 自定义域名才是 `/`。另外检查是不是在 Markdown 里直接写了 `/images/...` 这种根路径。

**改了站名后分享卡片还是旧的图？**  
`public/og.png` 是静态文件，改名后需要替换它或运行 `python scripts/generate-og.py` 重新生成。
