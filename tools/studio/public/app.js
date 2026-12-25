const $ = (id) => document.getElementById(id);

const els = {
  authDot: $('auth-dot'),
  authText: $('auth-text'),
  connectBtn: $('connect-btn'),
  previewWarning: $('preview-warning'),
  stageError: $('stage-error'),
  dropzone: $('dropzone'),
  dropzoneTitle: $('dropzone-title'),
  dropzoneSub: $('dropzone-sub'),
  fileInput: $('file-input'),
  fileCard: $('file-card'),
  fileSection: $('file-section'),
  fileTitle: $('file-title'),
  fileDesc: $('file-desc'),
  filePath: $('file-path'),
  fileUrl: $('file-url'),
  fileWordsRow: $('file-words-row'),
  fileWords: $('file-words'),
  fileHints: $('file-hints'),
  chooseAnother: $('choose-another'),
  uploadBtn: $('upload-btn'),
  discardBtn: $('discard-btn'),
  uploadProgress: $('upload-progress'),
  progressSteps: [...document.querySelectorAll('.progress__steps li')],
  progressText: $('progress-text'),
  progressActions: $('progress-actions'),
  progressLive: $('progress-live'),
  previewPanel: document.querySelector('.preview-panel'),
  previewPath: $('preview-path'),
  refreshPreview: $('refresh-preview'),
  openPreview: $('open-preview'),
  previewEmpty: $('preview-empty'),
  previewFrame: $('preview-frame'),
  authDialog: $('auth-dialog'),
  authCode: $('auth-code'),
  authMessage: $('auth-message'),
  authClose: $('auth-close'),
  copyCode: $('copy-code'),
  toast: $('toast'),
};

let serverStatus = null;
let auth = { connected: false, login: null, pending: null };
let staged = null;
let stagedSignature = '';
let previewReady = false;
let uploading = false;
let uploadState = { phase: 'idle' };
let deployTimer = null;
let toastTimer = null;
let statusPollBusy = false;
let lastIframeSrc = '';

const DEFAULT_DROP_TITLE = '把改好的 .md 文章拖到这里';
const DEFAULT_DROP_SUB = '或点击选择文件 · 一次一篇';

// ---------------------------------------------------------------------------
// tiny helpers
// ---------------------------------------------------------------------------

async function api(path, options = {}) {
  let response;
  try {
    response = await fetch(path, {
      ...options,
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    });
  } catch {
    return { ok: false, status: 0, data: { ok: false, error: '连接不到本地工具服务，请确认黑色窗口还开着。' } };
  }
  let data;
  try {
    data = await response.json();
  } catch {
    data = { ok: false, error: '本地服务返回了异常内容。' };
  }
  return { ok: response.ok && data.ok !== false, status: response.status, data };
}

function showToast(message) {
  if (!message) return;
  els.toast.textContent = message;
  els.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toast.hidden = true;
  }, 3200);
}

function clearError() {
  els.stageError.hidden = true;
  els.stageError.replaceChildren();
}

function showError(title, details = []) {
  els.stageError.replaceChildren();
  const strong = document.createElement('strong');
  strong.textContent = title;
  els.stageError.append(strong);
  if (details.length > 0) {
    const list = document.createElement('ul');
    for (const detail of details) {
      const li = document.createElement('li');
      li.textContent = detail;
      list.append(li);
    }
    els.stageError.append(list);
  }
  els.stageError.hidden = false;
}

function absoluteLiveUrl(previewPath) {
  // previewPath starts with "/", so resolve it *under* the project-site base.
  return new URL(previewPath.replace(/^\/+/, ''), 'https://dill626.github.io/fennel/').href;
}

function localPreviewUrl(previewPath) {
  const origin = serverStatus?.preview?.origin;
  if (origin) return new URL(previewPath, origin).href;
  const port = serverStatus?.preview?.port;
  if (!port) return previewPath;
  return `${location.protocol}//${location.hostname}:${port}${previewPath}`;
}

function stagedChanged(next) {
  const sig = next
    ? [next.section, next.fileName, next.uploaded, next.commitSha || '', next.previewUrl || ''].join('|')
    : '';
  if (sig === stagedSignature) return false;
  stagedSignature = sig;
  staged = next;
  return true;
}

// ---------------------------------------------------------------------------
// status / auth
// ---------------------------------------------------------------------------

function applyAuth(nextAuth) {
  const wasConnected = auth.connected;
  auth = nextAuth;
  els.authDot.classList.toggle('is-on', Boolean(auth.connected));
  els.authDot.classList.toggle(
    'is-busy',
    Boolean(!auth.connected && auth.pending && auth.pending.status === 'pending'),
  );
  if (auth.connected) {
    els.authText.textContent = `GitHub 已连接${auth.login ? ` · ${auth.login}` : ''}`;
    els.connectBtn.hidden = true;
  } else {
    els.authText.textContent =
      auth.pending && auth.pending.status === 'pending' ? '等待 GitHub 授权…' : 'GitHub 未连接';
    els.connectBtn.hidden = false;
  }
  if (!wasConnected && auth.connected) {
    closeAuthDialog();
    showToast('GitHub 已连接，可以上传发布了。');
  }
  updateAuthDialog();
  renderControls();
}

function applyPreview(nextPreview) {
  previewReady = Boolean(nextPreview.ready);
  els.previewPanel?.classList.toggle('is-loading', !previewReady);
  if (!previewReady) {
    els.previewWarning.textContent = nextPreview.error
      ? `本地预览服务启动失败：${nextPreview.error}`
      : '本地预览服务正在启动，请稍等几秒…';
    els.previewWarning.hidden = false;
  } else {
    els.previewWarning.hidden = true;
    els.previewWarning.textContent = '';
  }
  renderControls();
}

async function refreshStatus() {
  if (statusPollBusy) return;
  statusPollBusy = true;
  try {
    const result = await api('/api/status');
    if (!result.ok) return;
    serverStatus = result.data;
    applyPreview(serverStatus.preview);
    applyAuth(serverStatus.auth);
    const changed = stagedChanged(serverStatus.staged);
    if (changed) {
      if (!serverStatus.staged) {
        uploadState = { phase: 'idle' };
        stopDeployPolling();
      }
      renderStaged();
    } else {
      renderControls();
    }
  } finally {
    statusPollBusy = false;
  }
}

function updateAuthDialog() {
  if (!els.authDialog.open) return;
  if (auth.connected) {
    closeAuthDialog();
    return;
  }
  const pending = auth.pending;
  if (!pending) {
    els.authMessage.textContent = '';
    return;
  }
  els.authCode.textContent = pending.user_code || '----';
  if (pending.status === 'pending') {
    const minutes = Math.max(0, Math.ceil((pending.expires_in || 0) / 60));
    els.authMessage.textContent = pending.last_error
      ? `等待授权中…（${pending.last_error}）`
      : `等待你在 GitHub 上确认…代码约 ${minutes} 分钟内有效。`;
  } else if (pending.status === 'expired') {
    els.authMessage.textContent = '代码过期了，请关闭这个窗口，再点“连接 GitHub”重新获取。';
  } else if (pending.status === 'error') {
    els.authMessage.textContent = `授权失败：${pending.last_error || '请重新获取代码再试。'}`;
  } else {
    els.authMessage.textContent = '';
  }
}

function closeAuthDialog() {
  if (els.authDialog.open) els.authDialog.close();
}

async function openAuthDialog(pending) {
  if (!pending) return;
  els.authCode.textContent = pending.user_code || '----';
  els.authMessage.textContent = '';
  if (!els.authDialog.open) els.authDialog.showModal();
  updateAuthDialog();
}

async function requestAuth() {
  els.connectBtn.disabled = true;
  const result = await api('/api/auth/start', { method: 'POST' });
  els.connectBtn.disabled = false;
  if (!result.ok) {
    showError('连接 GitHub 失败', [result.data.error || '请稍后再试。']);
    return;
  }
  auth = result.data.auth;
  if (auth.connected) {
    applyAuth(auth);
    return;
  }
  await openAuthDialog(auth.pending);
}

// ---------------------------------------------------------------------------
// staged file + preview rendering
// ---------------------------------------------------------------------------

function setPreviewFrame(url) {
  if (!url) {
    els.previewFrame.hidden = true;
    els.previewFrame.removeAttribute('src');
    els.previewEmpty.hidden = false;
    lastIframeSrc = '';
    return;
  }
  if (url === lastIframeSrc) return;
  lastIframeSrc = url;
  els.previewEmpty.hidden = true;
  els.previewFrame.hidden = false;
  els.previewFrame.src = url;
}

function renderPreviewFrame(force = false) {
  if (!staged) {
    setPreviewFrame('');
    els.previewPath.textContent = '';
    els.refreshPreview.hidden = true;
    els.openPreview.hidden = true;
    return;
  }
  const base = localPreviewUrl(staged.previewPath);
  const url = force ? `${base}?v=${Date.now()}` : staged.previewUrl || `${base}?v=${Date.now()}`;
  if (force) lastIframeSrc = '';
  setPreviewFrame(url);
  els.previewPath.textContent = staged.previewPath;
  els.refreshPreview.hidden = false;
  els.openPreview.hidden = false;
  els.openPreview.href = base;
}

function progressStepState(phase, step) {
  if (phase === 'idle') return 'idle';
  if (phase === 'uploading') return step === 'upload' ? 'active' : 'idle';
  if (phase === 'build') return step === 'upload' ? 'done' : step === 'build' ? 'active' : 'idle';
  if (phase === 'success') return 'done';
  if (phase === 'error') {
    if (step === 'upload' && uploadState.failedAt === 'upload') return 'error';
    if (step === 'upload') return 'done';
    if (step === 'build') return uploadState.failedAt === 'build' ? 'error' : 'idle';
    return 'idle';
  }
  return 'idle';
}

function renderProgress() {
  const phase = uploadState.phase || 'idle';
  els.uploadProgress.hidden = phase === 'idle';
  if (phase === 'idle') return;

  for (const li of els.progressSteps) {
    li.dataset.state = progressStepState(phase, li.dataset.step);
  }

  els.progressText.classList.toggle('is-error', phase === 'error');
  els.progressText.textContent = uploadState.message || '';
  const actionUrl = uploadState.actionsUrl || uploadState.commitUrl || '';
  els.progressActions.hidden = !actionUrl;
  if (actionUrl) els.progressActions.href = actionUrl;

  const liveUrl = staged ? absoluteLiveUrl(staged.previewPath) : '';
  els.progressLive.hidden = phase !== 'success';
  if (phase === 'success' && liveUrl) els.progressLive.href = liveUrl;
}

function renderControls() {
  const canUpload =
    Boolean(staged) &&
    Boolean(auth.connected) &&
    previewReady &&
    !uploading &&
    !staged.uploaded &&
    !['uploading', 'build', 'success'].includes(uploadState.phase);
  els.uploadBtn.disabled = !canUpload;

  if (!staged) {
    els.uploadBtn.textContent = '上传并发布';
    return;
  }
  if (uploadState.phase === 'uploading') els.uploadBtn.textContent = '正在上传…';
  else if (uploadState.phase === 'build') els.uploadBtn.textContent = '正在部署…';
  else if (uploadState.phase === 'success') els.uploadBtn.textContent = '已上线';
  else if (staged.uploaded) els.uploadBtn.textContent = '已上传';
  else els.uploadBtn.textContent = '上传并发布';

  els.discardBtn.hidden = ['build', 'success'].includes(uploadState.phase) || staged.uploaded;
  els.discardBtn.disabled = uploading || uploadState.phase === 'uploading';
}

function renderStaged() {
  if (!staged) {
    els.fileCard.hidden = true;
    els.dropzone.classList.remove('is-compact');
    els.dropzoneTitle.textContent = DEFAULT_DROP_TITLE;
    els.dropzoneSub.textContent = DEFAULT_DROP_SUB;
    uploadState = { phase: 'idle' };
    renderProgress();
    renderPreviewFrame();
    renderControls();
    return;
  }

  els.dropzone.classList.add('is-compact');
  els.dropzoneTitle.textContent = '再拖一篇文章可以替换当前预览';
  els.dropzoneSub.textContent = '';
  els.fileCard.hidden = false;
  els.fileSection.textContent = `${staged.sectionLabel}文章`;
  els.fileTitle.textContent = staged.title;
  els.fileDesc.textContent = staged.description;
  els.filePath.textContent = staged.path;
  els.fileUrl.textContent = absoluteLiveUrl(staged.previewPath);
  if (staged.wordCount) {
    els.fileWordsRow.hidden = false;
    els.fileWords.textContent = `${Number(staged.wordCount).toLocaleString('zh-CN')} 字 · 自动计算（Obsidian 同款）`;
  } else {
    els.fileWordsRow.hidden = true;
    els.fileWords.textContent = '';
  }

  els.fileHints.replaceChildren();
  const hints = [...(staged.hints || [])];
  for (const hint of hints) {
    const li = document.createElement('li');
    li.textContent = hint;
    els.fileHints.append(li);
  }
  els.fileHints.hidden = hints.length === 0;

  renderPreviewFrame();
  renderProgress();
  renderControls();
}

// ---------------------------------------------------------------------------
// drop / choose / stage
// ---------------------------------------------------------------------------

function setDropBusy(busy) {
  els.dropzone.classList.toggle('is-busy', busy);
  els.dropzone.style.pointerEvents = busy ? 'none' : '';
}

async function handleFile(file) {
  if (!file) return;
  clearError();
  if (!file.name.toLowerCase().endsWith('.md')) {
    showError('只支持 Markdown 文章', ['请拖入以 .md 结尾的文件，例如 hello-world.md。']);
    return;
  }
  if (file.size > 2 * 1024 * 1024) {
    showError('文件太大了', ['文章 Markdown 文件不应超过 2 MB。']);
    return;
  }
  setDropBusy(true);
  let text;
  try {
    text = await file.text();
  } catch {
    setDropBusy(false);
    showError('读取文件失败', ['请再试一次，或检查文件是否被其他程序占用。']);
    return;
  }
  const result = await api('/api/stage', {
    method: 'POST',
    body: JSON.stringify({ fileName: file.name, content: text }),
  });
  setDropBusy(false);
  if (!result.ok) {
    const data = result.data;
    if (Array.isArray(data.errors)) {
      showError('这篇文章的 front matter 还有问题，先修好再拖进来：', data.errors);
    } else {
      showError('这篇文章暂时不能预览', [data.error || '未知错误']);
    }
    return;
  }
  uploadState = { phase: 'idle' };
  stopDeployPolling();
  stagedChanged(result.data.staged);
  staged = result.data.staged;
  renderStaged();
  showToast(`已识别为${staged.sectionLabel}文章，本地预览已更新。`);
  if (window.innerWidth <= 1080) {
    setTimeout(() => {
      els.previewPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 250);
  }
}

els.dropzone.addEventListener('click', (event) => {
  if (event.target === els.fileInput) return;
  els.fileInput.value = '';
  els.fileInput.click();
});

els.dropzone.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    els.dropzone.click();
  }
});

els.fileInput.addEventListener('click', (event) => event.stopPropagation());
els.fileInput.addEventListener('change', () => {
  const file = els.fileInput.files && els.fileInput.files[0];
  if (file) handleFile(file);
});

let dragDepth = 0;
els.dropzone.addEventListener('dragenter', (event) => {
  event.preventDefault();
  dragDepth += 1;
  els.dropzone.classList.add('is-dragging');
});
els.dropzone.addEventListener('dragover', (event) => {
  event.preventDefault();
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
});
els.dropzone.addEventListener('dragleave', () => {
  dragDepth = Math.max(0, dragDepth - 1);
  if (dragDepth === 0) els.dropzone.classList.remove('is-dragging');
});
els.dropzone.addEventListener('drop', (event) => {
  event.preventDefault();
  event.stopPropagation();
  dragDepth = 0;
  els.dropzone.classList.remove('is-dragging');
  const files = [...(event.dataTransfer?.files || [])];
  if (files.length === 0) return;
  if (files.length > 1) showToast('一次只处理一篇，已取第一篇文章。');
  handleFile(files[0]);
});

window.addEventListener('dragover', (event) => event.preventDefault());
window.addEventListener('drop', (event) => event.preventDefault());

els.chooseAnother.addEventListener('click', () => {
  els.fileInput.value = '';
  els.fileInput.click();
});

els.refreshPreview.addEventListener('click', () => {
  if (!staged) return;
  renderPreviewFrame(true);
  showToast('预览已刷新。');
});

// ---------------------------------------------------------------------------
// discard
// ---------------------------------------------------------------------------

els.discardBtn.addEventListener('click', async () => {
  if (uploading) return;
  els.discardBtn.disabled = true;
  const result = await api('/api/discard', { method: 'POST' });
  els.discardBtn.disabled = false;
  if (!result.ok) {
    showError('放弃失败', [result.data.error || '未知错误']);
    return;
  }
  uploadState = { phase: 'idle' };
  stopDeployPolling();
  clearError();
  staged = null;
  stagedSignature = '';
  renderStaged();
  showToast('已恢复到拖入前的本地文件。');
  refreshStatus();
});

// ---------------------------------------------------------------------------
// upload + deployment status
// ---------------------------------------------------------------------------

function stopDeployPolling() {
  if (deployTimer) clearTimeout(deployTimer);
  deployTimer = null;
}

function startDeployPolling(sha, attempt = 0) {
  stopDeployPolling();
  if (!sha) return;
  const tick = async () => {
    const result = await api(`/api/deploy-status?sha=${encodeURIComponent(sha)}`);
    if (!result.ok) {
      if (result.data?.code === 'AUTH_REQUIRED' || result.status === 401) {
        if (uploadState.phase === 'build') {
          uploadState.phase = 'error';
          uploadState.failedAt = 'build';
          uploadState.message = 'GitHub 登录失效了。请重新点“连接 GitHub”，再重新拖入文章上传。';
          renderStaged();
          refreshStatus();
        }
        return;
      }
      if (attempt < 120) {
        deployTimer = setTimeout(() => startDeployPolling(sha, attempt + 1), 3000);
      } else {
        uploadState.phase = 'error';
        uploadState.failedAt = 'build';
        uploadState.message = '查询部署状态超时了。可以点下面链接去 GitHub Actions 查看。';
        renderStaged();
      }
      return;
    }

    const data = result.data;
    if (data.htmlUrl) uploadState.actionsUrl = data.htmlUrl;

    if (data.status === 'completed') {
      if (data.conclusion === 'success') {
        uploadState.phase = 'success';
        uploadState.failedAt = null;
        uploadState.message = '已上线！刷新线上页面就能看到新文章。';
        renderStaged();
        showToast('发布成功，文章已经上线。');
      } else {
        uploadState.phase = 'error';
        uploadState.failedAt = 'build';
        uploadState.message = `GitHub Actions 部署失败（${data.conclusion || '失败'}）。点下面链接查看日志。`;
        renderStaged();
        showToast('部署失败，请查看 GitHub Actions 日志。');
      }
      return;
    }

    if (data.status === 'in_progress') {
      uploadState.message = 'GitHub Actions 正在构建和部署，请稍等…';
    } else if (data.status === 'queued') {
      uploadState.message = '已提交，GitHub Actions 正在排队…';
    } else {
      uploadState.message = '已提交，等待 GitHub 开始部署…';
    }
    renderStaged();
    if (attempt < 120) {
      deployTimer = setTimeout(() => startDeployPolling(sha, attempt + 1), 3000);
    } else {
      uploadState.phase = 'error';
      uploadState.failedAt = 'build';
      uploadState.message = '部署还在进行中，已超过等待时间。点下面链接去 GitHub Actions 查看。';
      renderStaged();
    }
  };
  tick();
}

els.uploadBtn.addEventListener('click', async () => {
  if (!staged || uploading) return;
  if (!auth.connected) {
    showToast('先连接 GitHub 才能上传。');
    await requestAuth();
    return;
  }
  clearError();
  uploading = true;
  uploadState = { phase: 'uploading', message: '正在把文章提交到 GitHub…' };
  renderStaged();

  const result = await api('/api/upload', { method: 'POST' });
  uploading = false;
  if (!result.ok) {
    uploadState = {
      phase: 'error',
      failedAt: 'upload',
      message: result.data.error || '上传失败，请稍后再试。',
    };
    renderStaged();
    showError('上传没有成功', [result.data.error || '请稍后再试。']);
    if (result.data.code === 'AUTH_REQUIRED') {
      await refreshStatus();
      await requestAuth();
    }
    return;
  }

  uploadState = {
    phase: 'build',
    failedAt: null,
    commitSha: result.data.commitSha,
    commitUrl: result.data.commitUrl,
    actionsUrl: result.data.commitUrl,
    message: '已提交到 GitHub，等待 Actions 开始部署…',
  };
  if (staged) {
    staged.uploaded = true;
    staged.commitSha = result.data.commitSha;
    staged.commitUrl = result.data.commitUrl;
  }
  renderStaged();
  await refreshStatus();
  startDeployPolling(result.data.commitSha);
});

// ---------------------------------------------------------------------------
// auth dialog
// ---------------------------------------------------------------------------

els.connectBtn.addEventListener('click', requestAuth);
els.authClose.addEventListener('click', closeAuthDialog);
els.authDialog.addEventListener('click', (event) => {
  if (event.target === els.authDialog) closeAuthDialog();
});
els.copyCode.addEventListener('click', async () => {
  const code = els.authCode.textContent.trim();
  if (!code || code === '----') return;
  try {
    await navigator.clipboard.writeText(code);
    showToast('授权码已复制。');
  } catch {
    showToast('复制失败，请手动选中授权码复制。');
  }
});

// ---------------------------------------------------------------------------
// boot
// ---------------------------------------------------------------------------

renderStaged();
refreshStatus();
setInterval(() => {
  if (!document.hidden) refreshStatus();
}, 1800);
