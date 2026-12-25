#!/usr/bin/env node
/**
 * 茴香地 · 更新工作台
 *
 * 一个只监听本机的本地网页工具：
 *   - 拖入 Markdown → 写入 src/content → Astro dev 自动渲染预览
 *   - 点「上传并发布」→ 通过 GitHub Contents API 提交 → 等待 Actions 部署
 *   - GitHub 登录使用 Device Flow，token 只保存在本机 LocalAppData 里
 *
 * 不使用任何前端框架，也不改系统 PATH / 设置。
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import net from 'node:net';
import { spawn, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';
import { fetch as proxyFetch, ProxyAgent } from 'undici';
import { slug as githubSlug } from 'github-slugger';
import { countObsidianWords } from './wordcount.mjs';

const require = createRequire(import.meta.url);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..', '..');
const CONTENT_ROOT = path.join(PROJECT_ROOT, 'src', 'content');
const STUDIO_PUBLIC = path.join(__dirname, 'public');
const ASTRO_BIN = path.join(PROJECT_ROOT, 'node_modules', 'astro', 'bin', 'astro.mjs');

const OWNER = 'dill626';
const REPO = 'fennel';
const BRANCH = 'main';
const LIVE_URL = 'https://dill626.github.io/fennel/';
const REPO_URL = 'https://github.com/dill626/fennel';
const REPO_API = `/repos/${OWNER}/${REPO}`;

const GITHUB_CLIENT_ID = '178c6fc778ccc68e1d6a';
const AUTH_FILE = path.join(
  process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'),
  'FennelStudio',
  'auth.json',
);
const STUDIO_STATE_FILE = path.join(path.dirname(AUTH_FILE), 'studio.json');

const args = process.argv.slice(2);
const noOpen = args.includes('--no-open');
const preferredStudioPort = Number(process.env.FENNEL_STUDIO_PORT || 4310);

let astroProcess = null;
let astroPort = null;
let astroOrigin = null;
let astroReady = false;
let astroOwned = false;
let astroStartError = null;
let shuttingDown = false;
const astroLogs = [];

let authState = loadAuth();
let authPending = null;
let authPollTimer = null;

let staged = null;

// ---------------------------------------------------------------------------
// small helpers
// ---------------------------------------------------------------------------

function log(message) {
  console.log(`[studio] ${message}`);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function addAstroLog(chunk) {
  const text = chunk.toString();
  for (const line of text.split(/\r?\n/)) {
    if (line.trim()) astroLogs.push(line);
  }
  if (astroLogs.length > 80) astroLogs.splice(0, astroLogs.length - 80);
}

function sendJson(res, status, body) {
  const data = Buffer.from(JSON.stringify(body));
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': data.length,
    'Cache-Control': 'no-store',
  });
  res.end(data);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 4 * 1024 * 1024) {
        reject(Object.assign(new Error('请求内容太大了（最多 4 MB）'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(Object.assign(new Error('请求格式不是有效的 JSON'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

// ---------------------------------------------------------------------------
// system proxy + GitHub HTTP
// ---------------------------------------------------------------------------

let dispatcher;
let dispatcherResolved = false;

function detectSystemProxy() {
  const envProxy = process.env.HTTPS_PROXY || process.env.https_proxy || process.env.HTTP_PROXY || process.env.http_proxy;
  if (envProxy) return envProxy;

  if (process.platform !== 'win32') return undefined;
  try {
    const output = execRegQuery();
    const enabled = /ProxyEnable\s+REG_DWORD\s+0x1\b/i.test(output);
    const match = output.match(/ProxyServer\s+REG_SZ\s+(\S+)/i);
    if (!enabled || !match) return undefined;
    let server = match[1].trim();
    if (server.includes('=')) {
      const map = Object.fromEntries(
        server
          .split(';')
          .map((part) => part.split('='))
          .filter((pair) => pair.length === 2),
      );
      server = map.https || map.http || '';
    }
    if (!server) return undefined;
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(server)) server = `http://${server}`;
    return server;
  } catch {
    return undefined;
  }
}

function execRegQuery() {
  // Lazy require here keeps startup simple and avoids loading child_process for non-Windows.
  const { execFileSync } = require('node:child_process');
  return execFileSync(
    'reg',
    ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings'],
    { encoding: 'utf8', timeout: 5000, windowsHide: true },
  );
}

function getDispatcher() {
  if (dispatcherResolved) return dispatcher;
  dispatcherResolved = true;
  const proxy = detectSystemProxy();
  if (proxy) {
    try {
      dispatcher = new ProxyAgent(proxy);
      log(`using system proxy ${proxy}`);
    } catch {
      dispatcher = undefined;
    }
  }
  return dispatcher;
}

async function githubFetch(url, options = {}) {
  const { headers = {}, ...rest } = options;
  const d = getDispatcher();
  const init = {
    ...rest,
    headers: {
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'fennel-studio',
      ...headers,
    },
  };
  if (d) init.dispatcher = d;
  return proxyFetch(url, init);
}

async function parseGithubResponse(response, context) {
  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!response.ok) {
    const error = new Error(
      (data && data.message) || `${context || 'GitHub 请求'} 失败（HTTP ${response.status}）`,
    );
    error.status = response.status;
    error.githubMessage = data && data.message ? data.message : null;
    throw error;
  }
  return data;
}

async function githubApi(apiPath, options = {}) {
  const token = options.token ?? authState?.access_token;
  if (!token) throw Object.assign(new Error('请先连接 GitHub'), { status: 401 });
  const { method = 'GET', body, token: _ignoredToken, ...rest } = options;
  const headers = { Authorization: `Bearer ${token}` };
  const init = { ...rest, method, headers };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json; charset=utf-8';
    init.body = JSON.stringify(body);
  }
  const response = await githubFetch(`https://api.github.com${apiPath}`, init);
  return parseGithubResponse(response, apiPath);
}

async function formPost(url, params) {
  const response = await proxyFetch(url, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent': 'fennel-studio',
    },
    body: new URLSearchParams(params),
    ...(getDispatcher() ? { dispatcher: getDispatcher() } : {}),
  });
  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`GitHub 返回了无法解析的内容（HTTP ${response.status}）`);
  }
}

// ---------------------------------------------------------------------------
// auth (GitHub OAuth device flow)
// ---------------------------------------------------------------------------

function loadAuth() {
  try {
    const parsed = JSON.parse(fs.readFileSync(AUTH_FILE, 'utf8'));
    if (parsed && parsed.access_token) return parsed;
  } catch {
    // no saved login yet
  }
  return null;
}

function saveAuth(next) {
  fs.mkdirSync(path.dirname(AUTH_FILE), { recursive: true });
  fs.writeFileSync(AUTH_FILE, JSON.stringify(next), { mode: 0o600 });
  authState = next;
}

function clearAuth() {
  authState = null;
  try {
    fs.unlinkSync(AUTH_FILE);
  } catch {
    // already gone
  }
}

function publicAuthPending() {
  if (!authPending) return null;
  return {
    status: authPending.status,
    user_code: authPending.user_code,
    verification_uri: authPending.verification_uri,
    expires_in: Math.max(0, Math.round((authPending.expires_at - Date.now()) / 1000)),
    interval: authPending.interval,
    last_error: authPending.last_error || null,
  };
}

function authPublic() {
  return {
    connected: Boolean(authState?.access_token),
    login: authState?.login || null,
    pending: publicAuthPending(),
  };
}

async function startAuth() {
  if (authState?.access_token) return authPublic();
  if (authPending?.status === 'pending' && Date.now() < authPending.expires_at) return authPublic();

  const result = await formPost('https://github.com/login/device/code', {
    client_id: GITHUB_CLIENT_ID,
    scope: 'repo',
  });
  if (!result.device_code) {
    throw Object.assign(new Error(result.error_description || 'GitHub 没有返回设备授权码'), { status: 502 });
  }
  authPending = {
    device_code: result.device_code,
    user_code: result.user_code,
    verification_uri: result.verification_uri || 'https://github.com/login/device',
    interval: Math.max(5, Number(result.interval) || 5),
    expires_at: Date.now() + (Number(result.expires_in) || 900) * 1000,
    status: 'pending',
    last_error: null,
  };
  scheduleAuthPoll(authPending.interval * 1000);
  return authPublic();
}

function scheduleAuthPoll(delay) {
  if (authPollTimer) clearTimeout(authPollTimer);
  authPollTimer = setTimeout(pollAuthOnce, delay);
}

async function pollAuthOnce() {
  authPollTimer = null;
  if (!authPending) return;
  if (Date.now() >= authPending.expires_at) {
    authPending.status = 'expired';
    return;
  }
  try {
    const result = await formPost('https://github.com/login/oauth/access_token', {
      client_id: GITHUB_CLIENT_ID,
      device_code: authPending.device_code,
      grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
    });
    if (result.access_token) {
      let login = null;
      try {
        const me = await githubApi('/user', { token: result.access_token });
        login = me.login || null;
      } catch {
        // The token is still saved; /api/upload will give a clear error if it is bad.
      }
      saveAuth({
        access_token: result.access_token,
        token_type: result.token_type,
        scope: result.scope,
        login,
        saved_at: Date.now(),
      });
      authPending = null;
      log(`GitHub connected as ${login || 'unknown'}`);
      return;
    }
    if (result.error === 'authorization_pending') {
      // keep waiting
    } else if (result.error === 'slow_down') {
      authPending.interval += 5;
      authPending.last_error = null;
    } else if (result.error) {
      authPending.status = 'error';
      authPending.last_error = result.error_description || result.error;
      return;
    }
  } catch (error) {
    authPending.last_error = error?.message || '网络错误，稍后自动重试';
  }
  if (authPending && authPending.status === 'pending') {
    scheduleAuthPoll(authPending.interval * 1000);
  }
}

// ---------------------------------------------------------------------------
// content staging
// ---------------------------------------------------------------------------

const FANFIC_KEYS = ['fandom', 'pairing', 'rating', 'warnings', 'status', 'wordCount', 'ao3Url'];
const VALID_SECTIONS = new Set(['life', 'fanfic']);

function splitFrontmatter(raw) {
  const text = String(raw).replace(/^\uFEFF/, '');
  const match = text.match(/^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/);
  if (!match) return null;
  return { yaml: match[1], body: text.slice(match[0].length) };
}

function setWordCountInFrontmatter(content, wordCount) {
  const lines = content.split(/\r?\n/);
  if (lines[0]?.trim() !== '---') return content;
  const end = lines.findIndex((line, index) => index > 0 && line.trim() === '---');
  if (end < 0) return content;
  let replaced = false;
  for (let index = 1; index < end; index++) {
    if (/^wordCount\s*:/.test(lines[index])) {
      lines[index] = `wordCount: ${wordCount}`;
      replaced = true;
      break;
    }
  }
  if (!replaced) lines.splice(end, 0, `wordCount: ${wordCount}`);
  return lines.join(content.includes('\r\n') ? '\r\n' : '\n');
}

function validateDate(value) {
  if (value instanceof Date) return !Number.isNaN(value.valueOf());
  if (typeof value !== 'string' && typeof value !== 'number') return false;
  return !Number.isNaN(new Date(value).valueOf());
}

function isStringArray(value) {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

/**
 * Mirrors the relevant rules in src/content.config.ts with friendly Chinese errors.
 * Astro's own schema check still runs when the page is requested by the dev server.
 */
function validateFrontmatter(data, section) {
  const errors = [];
  const requireText = (key, label = key) => {
    if (typeof data[key] !== 'string' || data[key].trim() === '') {
      errors.push(`${label}（${key}）必填，而且要是非空字符串。`);
    }
  };

  requireText('title', '标题');
  requireText('description', '摘要');
  if (!validateDate(data.date)) {
    errors.push('date 必填，请写成 2026-12-25 这样的日期。');
  }
  if (data.tags !== undefined && !isStringArray(data.tags)) {
    errors.push('tags 要是字符串数组，例如 [日常, 随笔]。');
  }
  if (data.draft !== undefined && typeof data.draft !== 'boolean') {
    errors.push('draft 只能是 true 或 false。');
  }

  if (section === 'fanfic') {
    requireText('fandom', '原作');
    requireText('pairing', 'CP');
    if (data.rating !== undefined && typeof data.rating !== 'string') {
      errors.push('rating 要是字符串，例如 全年龄。');
    }
    if (data.status !== undefined && !['已完结', '连载中'].includes(data.status)) {
      errors.push('status 只能填：已完结 / 连载中。');
    }
    if (data.warnings !== undefined && !isStringArray(data.warnings)) {
      errors.push('warnings 要是字符串数组；没有警告就写 []。');
    }
    if (
      data.wordCount !== undefined &&
      !(typeof data.wordCount === 'number' && Number.isInteger(data.wordCount) && data.wordCount > 0)
    ) {
      errors.push('wordCount 必须是纯数字（不写「字」），而且是大于 0 的整数。');
    }
    if (data.ao3Url !== undefined) {
      if (typeof data.ao3Url !== 'string' || !/^https?:\/\//i.test(data.ao3Url)) {
        errors.push('ao3Url 要是以 http:// 或 https:// 开头的完整链接。');
      }
    }
  }

  return errors;
}

function filenameHints(fileName) {
  const stem = fileName.replace(/\.md$/i, '');
  const hints = [];
  if (!/^[a-z0-9][a-z0-9-]*$/.test(stem)) {
    hints.push('文件名会成为网址的一部分（会自动转成小写 slug）。建议用英文小写 + 连字符，例如 my-new-post.md。');
  }
  if (!fileName.toLowerCase().endsWith('.md')) {
    hints.push('文件名需要以 .md 结尾。');
  }
  return hints;
}

function detectSection(fileName, data) {
  const lifeExists = fs.existsSync(path.join(CONTENT_ROOT, 'life', fileName));
  const fanficExists = fs.existsSync(path.join(CONTENT_ROOT, 'fanfic', fileName));
  if (lifeExists && !fanficExists) return 'life';
  if (fanficExists && !lifeExists) return 'fanfic';
  if (lifeExists && fanficExists) return null;
  return FANFIC_KEYS.some((key) => data[key] !== undefined) ? 'fanfic' : 'life';
}

async function waitForPreview(url, attempts = 12) {
  for (let i = 0; i < attempts; i++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(1500) });
      if (response.ok) return true;
    } catch {
      // dev server is still reloading; try again
    }
    await sleep(350);
  }
  return false;
}

function publicStaged() {
  if (!staged) return null;
  return {
    section: staged.section,
    sectionLabel: staged.section === 'fanfic' ? '同人' : '生活',
    fileName: staged.fileName,
    path: staged.repoPath,
    title: staged.title,
    description: staged.description,
    previewPath: staged.previewPath,
    previewUrl: staged.previewUrl,
    isNew: staged.isNew,
    wordCount: staged.wordCount ?? null,
    uploaded: staged.uploaded,
    commitSha: staged.commitSha || null,
    commitUrl: staged.commitUrl || null,
    hints: staged.hints || [],
  };
}

async function stageArticle(body) {
  const fileName = String(body.fileName || '').trim();
  const content = String(body.content ?? '');
  if (!fileName) throw Object.assign(new Error('缺少文件名'), { status: 400 });
  if (path.basename(fileName) !== fileName || fileName.includes('/') || fileName.includes('\\')) {
    throw Object.assign(new Error('文件名不能包含路径，只写文件名即可。'), { status: 400 });
  }
  if (!/\.md$/i.test(fileName)) {
    throw Object.assign(new Error('请拖入 .md 文件（Markdown）。'), { status: 400 });
  }
  if (fileName.length > 120) {
    throw Object.assign(new Error('文件名太长了，请缩短到 120 个字符以内。'), { status: 400 });
  }
  if (!content.trim()) throw Object.assign(new Error('文件是空的。'), { status: 400 });
  if (!astroReady) {
    throw Object.assign(new Error('本地预览服务还在启动，请等几秒再拖入。'), { status: 503 });
  }

  const split = splitFrontmatter(content);
  if (!split) {
    throw Object.assign(
      new Error('读不到 front matter。文章第一行必须是 ---，然后用一对 --- 包住标题等字段，开头前面不能有注释或空行。'),
      { status: 400 },
    );
  }

  let data;
  try {
    data = parseYaml(split.yaml);
  } catch (error) {
    throw Object.assign(new Error(`front matter 的 YAML 格式有误：${error.message}`), { status: 400 });
  }
  if (!isPlainObject(data)) {
    throw Object.assign(new Error('front matter 必须是一组「字段: 值」。'), { status: 400 });
  }

  let section = body.section;
  if (section !== undefined && !VALID_SECTIONS.has(section)) {
    throw Object.assign(new Error('栏目只能是 life 或 fanfic。'), { status: 400 });
  }
  if (!section) section = detectSection(fileName, data);
  if (!section) {
    throw Object.assign(new Error('生活与同人文件夹里都有同名文件，无法判断要更新哪一篇。请先改个文件名。'), { status: 400 });
  }

  // Fanfic word count is never something the author has to maintain manually:
  // use the same counting rule as Obsidian's core Word count status bar, then
  // write that number into the local copy that gets previewed and uploaded.
  let wordCount = null;
  let finalContent = content;
  if (section === 'fanfic') {
    wordCount = countObsidianWords(split.body);
    if (wordCount <= 0) {
      return { ok: false, errors: ['正文还是空的，写一点内容再拖进来。'], hints: filenameHints(fileName) };
    }
    data.wordCount = wordCount;
    finalContent = setWordCountInFrontmatter(content, wordCount);
  }

  const errors = validateFrontmatter(data, section);
  if (errors.length > 0) {
    return { ok: false, errors, hints: filenameHints(fileName) };
  }

  const prefix = section === 'fanfic' ? 'fanfic' : 'life';
  const fullPath = path.join(CONTENT_ROOT, prefix, fileName);
  const repoPath = `src/content/${prefix}/${fileName}`;

  // Only one unuploaded article is staged at a time. Dropping a different one
  // replaces the previous preview (and rolls its local change back).
  if (staged && !staged.uploaded && staged.fullPath !== fullPath) {
    if (staged.previous.exists) {
      fs.writeFileSync(staged.fullPath, staged.previous.content, 'utf8');
    } else if (fs.existsSync(staged.fullPath)) {
      fs.unlinkSync(staged.fullPath);
    }
    staged = null;
  }

  let previous = { exists: fs.existsSync(fullPath), content: null };
  if (previous.exists) previous.content = fs.readFileSync(fullPath, 'utf8');

  // If the same file is dropped again after an earlier preview, keep the very first original as the undo target.
  if (staged && staged.fullPath === fullPath && staged.uploaded === false) {
    previous = staged.previous;
  }

  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, finalContent, 'utf8');

  // Astro's glob loader turns entry filenames into github-slugger IDs
  // (Hanahaki.md -> "hanahaki"), so preview URLs must use the same slug.
  const previewPath = `/${prefix}/${encodeURIComponent(githubSlug(fileName.slice(0, -3)))}/`;
  const previewBase = `${astroOrigin}${previewPath}`;
  const previewReady = await waitForPreview(previewBase);
  const previewUrl = `${previewBase}?v=${Date.now()}`;

  const hints = filenameHints(fileName);
  if (!previewReady) {
    hints.push('本地预览页面还没刷新好；如果预览显示 404，点一下「刷新预览」。');
  }

  staged = {
    section,
    fileName,
    fullPath,
    repoPath,
    previewPath,
    previewUrl,
    title: data.title,
    description: data.description,
    wordCount,
    isNew: !previous.exists,
    uploaded: false,
    hints,
    previous,
  };

  return { ok: true, staged: publicStaged() };
}

function discardStaged() {
  if (!staged) throw Object.assign(new Error('现在没有待上传的改动。'), { status: 400 });
  if (staged.uploaded) throw Object.assign(new Error('这篇已经上传了，不能在这里撤回。'), { status: 409 });
  if (staged.previous.exists) {
    fs.writeFileSync(staged.fullPath, staged.previous.content, 'utf8');
  } else if (fs.existsSync(staged.fullPath)) {
    fs.unlinkSync(staged.fullPath);
  }
  staged = null;
}

// ---------------------------------------------------------------------------
// upload + deploy status
// ---------------------------------------------------------------------------

function encodeRepoPath(p) {
  return p.split('/').map(encodeURIComponent).join('/');
}

async function uploadStaged() {
  if (!staged) throw Object.assign(new Error('还没有拖入文章。'), { status: 400 });
  if (staged.uploaded) throw Object.assign(new Error('这篇已经上传过了，不需要再点一次。'), { status: 409 });
  if (!authState?.access_token) {
    throw Object.assign(new Error('请先连接 GitHub。'), { status: 401, code: 'AUTH_REQUIRED' });
  }

  const content = fs.readFileSync(staged.fullPath, 'utf8');
  let remoteSha = null;
  try {
    const meta = await githubApi(`${REPO_API}/contents/${encodeRepoPath(staged.repoPath)}?ref=${BRANCH}`);
    remoteSha = meta.sha;
  } catch (error) {
    if (error.status !== 404) throw error;
  }

  const payload = {
    message: `Update article: ${staged.title}`,
    content: Buffer.from(content, 'utf8').toString('base64'),
    branch: BRANCH,
  };
  if (remoteSha) payload.sha = remoteSha;

  let result;
  try {
    result = await githubApi(`${REPO_API}/contents/${encodeRepoPath(staged.repoPath)}`, {
      method: 'PUT',
      body: payload,
    });
  } catch (error) {
    if (error.status === 401) clearAuth();
    throw error;
  }

  staged.uploaded = true;
  staged.commitSha = result.commit.sha;
  staged.commitUrl = result.commit.html_url;
  staged.previous = { exists: true, content: null };
  log(`committed ${staged.repoPath} as ${staged.commitSha}`);
  return {
    ok: true,
    commitSha: result.commit.sha,
    commitUrl: result.commit.html_url,
    liveUrl: LIVE_URL,
    repoPath: staged.repoPath,
  };
}

async function getDeployStatus(sha) {
  if (!/^[0-9a-f]{40}$/i.test(sha)) throw Object.assign(new Error('commit 编号无效。'), { status: 400 });
  const data = await githubApi(`${REPO_API}/actions/runs?head_sha=${sha}&per_page=5`);
  const runs = Array.isArray(data.workflow_runs) ? data.workflow_runs : [];
  const run = runs[0] || null;
  if (!run) return { ok: true, status: 'waiting', conclusion: null, htmlUrl: null };
  return {
    ok: true,
    status: run.status,
    conclusion: run.conclusion,
    htmlUrl: run.html_url,
    updatedAt: run.updated_at,
  };
}

// ---------------------------------------------------------------------------
// local Astro dev server
// ---------------------------------------------------------------------------

function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

function findExistingAstroInfo() {
  try {
    const output = execFileSync(process.execPath, [ASTRO_BIN, 'dev', 'status'], {
      cwd: PROJECT_ROOT,
      encoding: 'utf8',
      timeout: 10000,
      windowsHide: true,
      env: { ...process.env, ASTRO_TELEMETRY_DISABLED: '1', NO_COLOR: '1' },
    });
    const match = String(output).match(/http:\/\/[^\s)]+/i);
    if (!match) return null;
    const url = new URL(match[0]);
    return { origin: url.origin, port: Number(url.port) };
  } catch {
    return null;
  }
}

async function startAstro() {
  try {
    if (!fs.existsSync(ASTRO_BIN)) {
      throw new Error('找不到 Astro。请先在项目里运行 pnpm install。');
    }

    // Astro 7 allows only one dev server per project. If one is already running
    // (e.g. an old studio window or `preview.cmd`), reuse it instead of spawning
    // a second server that would immediately exit with code 1.
    const existing = findExistingAstroInfo();
    if (existing) {
      astroPort = existing.port;
      astroOrigin = existing.origin;
      astroOwned = false;
      try {
        const response = await fetch(`${astroOrigin}/`, {
          signal: AbortSignal.timeout(2000),
        });
        if (response.ok) {
          astroReady = true;
          astroStartError = null;
          log(`reusing preview server at ${astroOrigin}`);
          return;
        }
      } catch {
        // fall through to the readable error below
      }
      astroStartError = `检测到已有预览服务在 ${astroOrigin}，但它暂时没有响应。请关掉旧的预览窗口后再试。`;
      return;
    }

    astroPort = await getFreePort();
    astroOrigin = `http://127.0.0.1:${astroPort}`;
    astroOwned = true;
    astroProcess = spawn(
      process.execPath,
      [ASTRO_BIN, 'dev', '--port', String(astroPort), '--host', '127.0.0.1'],
      {
        cwd: PROJECT_ROOT,
        env: { ...process.env, ASTRO_TELEMETRY_DISABLED: '1', NO_COLOR: '1' },
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
      },
    );
    astroProcess.stdout.on('data', addAstroLog);
    astroProcess.stderr.on('data', addAstroLog);
    astroProcess.on('error', (error) => {
      astroReady = false;
      astroStartError = error.message;
    });
    astroProcess.on('exit', (code) => {
      astroReady = false;
      if (!shuttingDown) {
        astroStartError = `预览服务退出了（code ${code}）。请关闭黑色窗口后重新双击“一键更新.cmd”。`;
        log(`astro dev exited with code ${code}`);
      }
    });

    for (let i = 0; i < 90; i++) {
      if (astroProcess.exitCode !== null) break;
      try {
        const response = await fetch(`${astroOrigin}/`, {
          signal: AbortSignal.timeout(1200),
        });
        if (response.ok) {
          astroReady = true;
          astroStartError = null;
          log(`preview ready at ${astroOrigin}`);
          return;
        }
      } catch {
        // not ready yet
      }
      await sleep(500);
    }
    if (!astroReady) {
      astroStartError ||= '本地预览服务没有在预期时间内启动。' + (astroLogs.length ? '\n' + astroLogs.slice(-8).join('\n') : '');
    }
  } catch (error) {
    astroStartError = error?.message || '本地预览启动失败。';
    log(`astro start failed: ${astroStartError}`);
  }
}

function stopAstro() {
  if (!astroOwned || !astroProcess || astroProcess.exitCode !== null) return;
  try {
    astroProcess.kill();
  } catch {
    // ignore
  }
}

// ---------------------------------------------------------------------------
// HTTP server
// ---------------------------------------------------------------------------

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

function serveFile(res, filePath) {
  fs.readFile(filePath, (error, data) => {
    if (error) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
      'Content-Length': data.length,
      'Cache-Control': 'no-store',
    });
    res.end(data);
  });
}

function statusPayload() {
  return {
    ok: true,
    app: {
      studio: 'fennel-studio',
      repo: `${OWNER}/${REPO}`,
      repoUrl: REPO_URL,
      liveUrl: LIVE_URL,
      branch: BRANCH,
    },
    preview: {
      ready: astroReady,
      port: astroPort,
      origin: astroOrigin,
      error: astroStartError,
      logs: astroStartError ? astroLogs.slice(-6) : [],
    },
    auth: authPublic(),
    staged: publicStaged(),
  };
}

async function handleApi(req, res, url) {
  if (req.method === 'GET' && url.pathname === '/api/status') {
    return sendJson(res, 200, statusPayload());
  }

  if (req.method === 'POST' && url.pathname === '/api/auth/start') {
    try {
      const auth = await startAuth();
      return sendJson(res, 200, { ok: true, auth });
    } catch (error) {
      return sendJson(res, error.status || 502, { ok: false, error: error.message });
    }
  }

  if (req.method === 'POST' && url.pathname === '/api/auth/logout') {
    clearAuth();
    authPending = null;
    if (authPollTimer) clearTimeout(authPollTimer);
    authPollTimer = null;
    return sendJson(res, 200, { ok: true });
  }

  if (req.method === 'POST' && url.pathname === '/api/stage') {
    let body;
    try {
      body = await readJsonBody(req);
      const result = await stageArticle(body);
      return sendJson(res, result.ok ? 200 : 400, result);
    } catch (error) {
      return sendJson(res, error.status || 400, { ok: false, error: error.message });
    }
  }

  if (req.method === 'POST' && url.pathname === '/api/discard') {
    try {
      discardStaged();
      return sendJson(res, 200, { ok: true });
    } catch (error) {
      return sendJson(res, error.status || 400, { ok: false, error: error.message });
    }
  }

  if (req.method === 'POST' && url.pathname === '/api/upload') {
    try {
      const result = await uploadStaged();
      return sendJson(res, 200, result);
    } catch (error) {
      if (error.status === 401) clearAuth();
      return sendJson(res, error.status || 500, {
        ok: false,
        code: error.status === 401 ? 'AUTH_REQUIRED' : undefined,
        error: error.message || '上传失败',
      });
    }
  }

  if (req.method === 'GET' && url.pathname === '/api/deploy-status') {
    try {
      const result = await getDeployStatus(url.searchParams.get('sha') || '');
      return sendJson(res, 200, result);
    } catch (error) {
      if (error.status === 401) clearAuth();
      return sendJson(res, error.status || 500, {
        ok: false,
        error: error.message || '查询部署状态失败',
      });
    }
  }

  return sendJson(res, 404, { ok: false, error: 'Not found' });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    if (url.pathname.startsWith('/api/')) return await handleApi(req, res, url);

    if (req.method === 'GET') {
      if (url.pathname === '/' || url.pathname === '/index.html') {
        return serveFile(res, path.join(STUDIO_PUBLIC, 'index.html'));
      }
      if (url.pathname === '/app.js') return serveFile(res, path.join(STUDIO_PUBLIC, 'app.js'));
      if (url.pathname === '/style.css') return serveFile(res, path.join(STUDIO_PUBLIC, 'style.css'));
      if (url.pathname === '/favicon.svg') return serveFile(res, path.join(PROJECT_ROOT, 'public', 'favicon.svg'));
    }

    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
  } catch (error) {
    log(`request error: ${error?.stack || error}`);
    if (!res.headersSent) sendJson(res, 500, { ok: false, error: '本地工具内部错误' });
    else res.end();
  }
});

function openBrowser(url) {
  if (process.platform === 'win32') {
    const child = spawn('cmd.exe', ['/c', 'start', '', url], {
      stdio: 'ignore',
      detached: true,
      windowsHide: true,
    });
    child.unref();
  }
}

function saveStudioState(url) {
  try {
    fs.mkdirSync(path.dirname(STUDIO_STATE_FILE), { recursive: true });
    fs.writeFileSync(
      STUDIO_STATE_FILE,
      JSON.stringify({
        url,
        port: Number(new URL(url).port),
        pid: process.pid,
        startedAt: Date.now(),
      }),
    );
  } catch {
    // not critical
  }
}

function removeStudioState() {
  try {
    const saved = JSON.parse(fs.readFileSync(STUDIO_STATE_FILE, 'utf8'));
    if (saved.pid === process.pid) fs.unlinkSync(STUDIO_STATE_FILE);
  } catch {
    // no state file or someone else's state file
  }
}

async function findExistingStudioUrl() {
  try {
    const saved = JSON.parse(fs.readFileSync(STUDIO_STATE_FILE, 'utf8'));
    if (!saved.url) return null;
    const response = await fetch(`${saved.url.replace(/\/+$/, '')}/api/status`, {
      signal: AbortSignal.timeout(1800),
    });
    if (!response.ok) return null;
    const data = await response.json();
    if (data?.ok && data.app?.studio === 'fennel-studio') return saved.url;
  } catch {
    // stale state file
  }
  return null;
}

async function listenOnFreeStudioPort() {
  for (let port = preferredStudioPort; port < preferredStudioPort + 30; port++) {
    const ok = await new Promise((resolve) => {
      const onError = (error) => {
        server.off('listening', onListening);
        if (error.code === 'EADDRINUSE') resolve(false);
        else resolve(false);
      };
      const onListening = () => {
        server.off('error', onError);
        resolve(true);
      };
      server.once('error', onError);
      server.once('listening', onListening);
      server.listen(port, '127.0.0.1');
    });
    if (ok) {
      const url = `http://127.0.0.1:${port}/`;
      saveStudioState(url);
      log(`Fennel Studio: ${url}`);
      log('Keep this window open. Press Ctrl+C to stop.');
      if (!noOpen) openBrowser(url);
      return;
    }
  }
  throw new Error('找不到可用端口。');
}

function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  if (authPollTimer) clearTimeout(authPollTimer);
  stopAstro();
  removeStudioState();
  try {
    server.close();
  } catch {
    // ignore
  }
}

process.on('SIGINT', () => {
  shutdown();
  setTimeout(() => process.exit(0), 200);
});
process.on('SIGTERM', () => {
  shutdown();
  setTimeout(() => process.exit(0), 200);
});
process.on('SIGHUP', () => {
  shutdown();
  setTimeout(() => process.exit(0), 200);
});
process.on('exit', shutdown);

try {
  const existingStudio = await findExistingStudioUrl();
  if (existingStudio) {
    log(`Studio is already running at ${existingStudio} — opening the existing one.`);
    if (!noOpen) openBrowser(existingStudio);
    process.exit(0);
  }
  await listenOnFreeStudioPort();
  startAstro(); // deliberately not awaited: the studio UI can show a loading state
} catch (error) {
  console.error(`[studio] failed to start: ${error?.message || error}`);
  process.exit(1);
}
