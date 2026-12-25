# 日常更新：本地预览 → 提交上线

> **现在有更简单的办法：** 双击项目根目录的 **`一键更新.cmd`**，把 `.md` 文章拖进去就能自动预览，再点“上传并发布”。
> 说明见 [STUDIO.md](STUDIO.md)。下面的手动步骤保留作为备用。

以后改文章不需要再找我了。流程是：

**在本地改文件 → 用本地预览确认 → 把改动推到 GitHub 的 `main` 分支 → GitHub Actions 自动更新线上。**

## 1. 改文章

- 生活文章：`src/content/life/*.md`
- 同人文章：`src/content/fanfic/*.md`
- 复制模板：`templates/life-post.md`、`templates/fanfic-post.md`

每一篇开头的 `---` 到下一个 `---` 是 front matter。它必须从文件的**第一行**开始，前面不能放 HTML 注释、空行或其他文字。

同人文章至少要有 `fandom` 和 `pairing` 两个字段，其他字段可以按模板补。日期写成 `2026-12-25` 这种格式最好；`draft: true` 的文章只在本机开发预览里可见，正式构建不会生成。

## 2. 本地预览

最省事的方法：**双击项目根目录的 `preview.cmd`**。

它会：

- 第一次自动安装依赖（已有 `node_modules` 就跳过）；
- 启动本地开发服务器；
- 自动打开浏览器，地址是 **http://localhost:4321**。

修改保存后，回到浏览器刷新一下就能看到。新建或删除文章也会自动识别。

**预览窗口要一直开着**；关掉窗口或按 `Ctrl+C` 就停止。也可以在这个文件夹打开终端，运行：

```powershell
.\preview.cmd
```

`preview.cmd` 会优先使用这台电脑上 DSH 自带的 Node 和 pnpm（`%USERPROFILE%\.dsh\dsh-runtimes\...`）；如果找不到，才用系统 PATH 里的 `node` / `pnpm`，需要 Node 24 和 pnpm 11。换到别的电脑时，记得先装 Node 24 和 pnpm。

如果只想做生产构建检查（终端里要能找到 node / pnpm）：

```powershell
pnpm check
pnpm build
pnpm preview
```

`draft: true` 在本地 `preview.cmd` 里能看到，但正式部署时会隐藏——这是正常的。

## 3. 提交到 GitHub

下面任意一种方式都行，选一个顺手的。

### 方式 A：GitHub 网页（不用装任何东西）

适合偶尔改一两篇：

1. 打开 https://github.com/dill626/fennel
2. **改已有文章**：进入 `src/content/life/hello-world.md` 或 `src/content/fanfic/after-storm.md`，点右上角的铅笔，粘贴本地改好的全文。
3. **新建文章**：Add file → Create new file，文件名填完整路径，例如 `src/content/life/my-new-post.md`，粘贴带 front matter 的正文。
4. 点 **Commit changes**，直接提交到 `main`。
5. 等一到两分钟，到仓库的 **Actions** 页面看到 `Deploy to GitHub Pages` 变成绿色，再刷新 https://dill626.github.io/fennel/ 查看。

注意：用这种方式时，本地预览看到的是本地文件，**要记得把同样的改动贴到 GitHub 上**才会更新线上。

### 方式 B：GitHub Desktop（推荐长期使用）

1. 安装 [GitHub Desktop](https://desktop.github.com/)，用 `dill626` 登录。
2. **File → Clone repository** → 选 `dill626/fennel` → 选一个本地文件夹（例如 `D:\fish\fennel`）。
3. 用 VS Code 打开这个新文件夹，按第 1 节改文章；双击里面的 `preview.cmd` 预览。
4. 回到 GitHub Desktop，左下角填 Summary（例如 `更新文章`）→ **Commit to main** → **Push origin**。
5. 等仓库 Actions 变绿，刷新线上网址。

**以后长期就用 GitHub Desktop 克隆出来的那个文件夹**，不要和旧的 `D:\fish\qixidi` 同时改来改去，否则容易不知道哪份是最新的。如果两边都改过，用 GitHub Desktop 的 Fetch / Pull 或告诉我来合并。

### 方式 C：Git 命令行（已经装了 Git 的话）

第一次：

```powershell
git clone https://github.com/dill626/fennel.git
cd fennel
```

以后每次：

```powershell
git pull
# 改文章、.\preview.cmd 预览
git add -A
git commit -m "更新文章"
git push
```

这台电脑目前没有把 `git` 装到 PATH 里（需要在 PowerShell 里能运行 `git --version`），所以方式 C 要先安装 Git for Windows；不想装就用方式 A 或 B。

## 4. 怎么确认已经上线

1. 仓库的 **Actions** 页面：`Deploy to GitHub Pages` 是绿色 ✓。
2. 打开 https://dill626.github.io/fennel/ ，按 `Ctrl+F5` 强制刷新。
3. 如果刚提交还是旧内容，等一两分钟；如果 Actions 是红色，点进去看失败的步骤——最常见的原因是某篇 Markdown 的 front matter 字段漏了或日期/缩进格式不对。

本地检查可以在提交前发现大部分 front matter 问题（在项目文件夹里，用能访问 node / pnpm 的终端）：

```powershell
pnpm check
```

新文章的网址就是文件名去掉 `.md`，例如 `src/content/fanfic/my-story.md` → `/fanfic/my-story/`。

列表按 `date` 从新到旧排。同一天有多篇文章时，建议把 `date` 写成带时区的时间，例如 `2026-12-25T14:39:21+08:00`；Obsidian 模板会自动写成这个格式。新写的文章会自动排在最前面。

## 5. 常见问题

- **`preview.cmd` 双击闪退**：在该文件夹打开 PowerShell 运行 `.\preview.cmd`，或者右键“编辑”看提示；也可能是 4321 端口被另一个预览占用了，关掉旧的预览窗口或重启电脑再试。
- **改了文章浏览器没变化**：确认按了保存；还在同一个本地预览窗口里；试试刷新。
- **线上没变化**：先看 GitHub Actions 是否成功，再确认你是 push 到了 `main` 分支，最后 `Ctrl+F5`。
- **文章页 404**：检查文件名和 front matter 是否有效；新文章要等 Actions 完成后才会上线。
- **评论区加载不出来**：评论区用 giscus，依赖 GitHub Discussions。先确认浏览器已登录 GitHub，再检查仓库的 Discussions 是否开启、giscus App 是否装在 `fennel` 上；步骤见 [COMMENTS.md](COMMENTS.md)。
