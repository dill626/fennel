import { defineConfig } from 'astro/config';

/**
 * 站点地址会按部署位置自动推断：
 * - GitHub 用户站（仓库名是 `<owner>.github.io`）：https://<owner>.github.io/
 * - GitHub 项目站（其他仓库名）：https://<owner>.github.io/<repo>/
 * - 本地开发：http://localhost:4321/
 *
 * 以后绑了自定义域名，可以在 GitHub 仓库的
 * Settings → Secrets and variables → Actions → Variables 里设置：
 *   SITE_URL=https://your-domain.com
 *   BASE_PATH=/
 */
const repository = process.env.GITHUB_REPOSITORY ?? '';
const [owner = '', repo = ''] = repository.split('/');
const onGitHub = Boolean(owner && repo);
const isRootSite = onGitHub && repo.toLowerCase() === `${owner.toLowerCase()}.github.io`;

const site =
  process.env.SITE_URL?.trim() ||
  (onGitHub ? `https://${owner}.github.io` : 'http://localhost:4321');
const base =
  process.env.BASE_PATH?.trim() || (onGitHub && !isRootSite ? `/${repo}/` : '/');

export default defineConfig({
  site,
  base,
});
