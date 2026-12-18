// 实验场交互：编辑器、高亮、运行、分享、下载。

import { runYayan } from './interpreter.mjs';
import { highlightLines } from '../../lib/highlight.mjs';

type Example = {
  id: string;
  file: string;
  title: Record<string, string>;
  desc: Record<string, string>;
  category: Record<string, string>;
  code: string;
};

const root = document.querySelector<HTMLElement>('[data-playground]');
if (root) {
  const dataNode = document.getElementById('playground-data');
  const examples: Example[] = dataNode ? JSON.parse(dataNode.textContent || '[]') : [];
  const lang = document.body.dataset.lang || 'zh';
  const pick = (value: Record<string, string>) => value[lang] || value.zh || '';

  const textarea = root.querySelector<HTMLTextAreaElement>('[data-pg-input]')!;
  const highlight = root.querySelector<HTMLElement>('[data-pg-highlight]')!;
  const output = root.querySelector<HTMLElement>('[data-pg-output]')!;
  const status = root.querySelector<HTMLElement>('[data-pg-status]')!;
  const meta = root.querySelector<HTMLElement>('[data-pg-meta]')!;
  const fileName = root.querySelector<HTMLElement>('[data-pg-file]')!;
  const list = root.querySelector<HTMLElement>('[data-pg-examples]')!;
  const runButton = root.querySelector<HTMLButtonElement>('[data-pg-run]')!;
  const shareButton = root.querySelector<HTMLButtonElement>('[data-pg-share]')!;
  const downloadButton = root.querySelector<HTMLButtonElement>('[data-pg-download]')!;
  const copyOutputButton = root.querySelector<HTMLButtonElement>('[data-pg-copy-output]')!;
  const resetButton = root.querySelector<HTMLButtonElement>('[data-pg-reset]')!;
  const clearButton = root.querySelector<HTMLButtonElement>('[data-pg-clear]')!;
  const labels = JSON.parse(root.dataset.labels || '{}');
  let current = examples[0];
  let lastOutput = '';

  function renderHighlight() {
    const lines = highlightLines(textarea.value, '雅言');
    highlight.innerHTML = lines.map((line, index) => `<span class="pg-line"><span class="pg-line-no">${index + 1}</span><span class="pg-line-body">${line || ' '}</span></span>`).join('');
    syncScroll();
  }

  function syncScroll() {
    highlight.scrollTop = textarea.scrollTop;
    highlight.scrollLeft = textarea.scrollLeft;
  }

  function setStatus(kind: 'ready' | 'ok' | 'error' | 'idle', text: string) {
    status.dataset.state = kind;
    status.querySelector('[data-pg-status-text]')!.textContent = text;
  }

  function renderList() {
    list.innerHTML = examples.map((example) => `
      <button type="button" class="pg-example${example.id === current?.id ? ' is-active' : ''}" data-pg-example="${example.id}">
        <span class="pg-example-cat">${pick(example.category)}</span>
        <strong>${pick(example.title)}</strong>
        <small>${pick(example.desc)}</small>
      </button>
    `).join('');
    list.querySelectorAll<HTMLElement>('[data-pg-example]').forEach((button) => {
      button.addEventListener('click', () => {
        const found = examples.find((item) => item.id === button.dataset.pgExample);
        if (!found) return;
        loadExample(found);
        if (window.innerWidth < 1100) root.classList.remove('pg-sidebar-open');
      });
    });
  }

  function loadExample(example: Example) {
    current = example;
    textarea.value = example.code;
    fileName.textContent = example.file;
    renderHighlight();
    renderList();
    resetOutput();
    setStatus('ready', labels.statusReady);
    meta.textContent = labels.verified;
    textarea.scrollTop = 0;
  }

  function resetOutput() {
    output.innerHTML = `<div class="pg-output-empty">${labels.outputEmpty}</div>`;
    lastOutput = '';
  }

  function run() {
    setStatus('ready', labels.running);
    runButton.disabled = true;
    const start = performance.now();
    const result = runYayan(textarea.value, { maxSteps: 200000, maxOutputLines: 500 });
    const elapsed = Math.round(performance.now() - start);
    const lines = result.output.length
      ? result.output.map((line, index) => `<span class="pg-out-line"><span class="pg-out-no">${index + 1}</span><span>${escapeHtml(line) || ' '}</span></span>`).join('')
      : `<div class="pg-output-empty">${labels.outputEmpty}</div>`;
    lastOutput = result.output.join('\n');
    if (result.ok) {
      output.innerHTML = lines;
      setStatus('ok', `${labels.statusOk} · ${result.steps} ${labels.steps} · ${elapsed} ms`);
    } else {
      const error = result.error;
      output.innerHTML = `${lines}<div class="pg-error"><span class="pg-error-code">${escapeHtml(error.code)}</span><strong>${labels.errorTitle}</strong><span>${labels.line} ${error.line} · ${labels.column} ${error.column}</span><p>${escapeHtml(error.message)}</p></div>`;
      setStatus('error', `${labels.statusError} · ${error.code}`);
    }
    runButton.disabled = false;
    output.scrollTop = 0;
  }

  function escapeHtml(value: string) {
    return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  }

  textarea.addEventListener('input', () => {
    renderHighlight();
    setStatus('ready', labels.statusIdle);
  });
  textarea.addEventListener('scroll', syncScroll, { passive: true });
  textarea.addEventListener('keydown', (event) => {
    if (event.key === 'Tab') {
      event.preventDefault();
      const { selectionStart, selectionEnd, value } = textarea;
      textarea.value = `${value.slice(0, selectionStart)}    ${value.slice(selectionEnd)}`;
      textarea.selectionStart = textarea.selectionEnd = selectionStart + 4;
      renderHighlight();
    }
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      run();
    }
  });

  runButton.addEventListener('click', run);
  resetButton.addEventListener('click', () => current && loadExample(current));
  clearButton.addEventListener('click', () => {
    textarea.value = '“新的雅言程序。”\n';
    renderHighlight();
    resetOutput();
    setStatus('ready', labels.statusIdle);
  });
  downloadButton.addEventListener('click', () => {
    const blob = new Blob([textarea.value], { type: 'text/plain;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = current?.file || '程序.雅';
    link.click();
    URL.revokeObjectURL(link.href);
  });
  copyOutputButton.addEventListener('click', async () => {
    if (!lastOutput) return;
    await navigator.clipboard.writeText(lastOutput);
    const original = copyOutputButton.textContent;
    copyOutputButton.textContent = labels.outputCopied;
    window.setTimeout(() => { copyOutputButton.textContent = original; }, 1500);
  });
  shareButton.addEventListener('click', async () => {
    const bytes = new TextEncoder().encode(textarea.value);
    let binary = '';
    bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
    const encoded = btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
    const url = `${location.origin}${location.pathname}#code=${encoded}`;
    history.replaceState(null, '', `#code=${encoded}`);
    await navigator.clipboard.writeText(url);
    const original = shareButton.textContent;
    shareButton.textContent = labels.shared;
    window.setTimeout(() => { shareButton.textContent = original; }, 1600);
  });

  const match = location.hash.match(/code=([^&]+)/);
  if (match) {
    try {
      const base64 = match[1].replaceAll('-', '+').replaceAll('_', '/');
      const binary = atob(base64);
      const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
      const decoded = new TextDecoder().decode(bytes);
      if (decoded.trim()) {
        current = { ...examples[0], code: decoded, file: '分享的代码.雅' };
      }
    } catch (error) {
      console.warn('无法解析分享链接', error);
    }
  }

  renderList();
  loadExample(current);
}
