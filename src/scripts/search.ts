// 全站搜索：基于构建期生成的 Pagefind 索引，支持多语言与键盘操作。
import { SITE } from '../data/site';

interface PagefindResultData {
  url: string;
  excerpt?: string;
  content?: string;
  meta?: { title?: string; [key: string]: string | undefined };
}

const dialog = document.querySelector<HTMLDialogElement>('[data-search-dialog]');
const input = dialog?.querySelector<HTMLInputElement>('[data-search-input]');
const resultsHost = dialog?.querySelector<HTMLElement>('[data-search-results]');
const suggestions = dialog?.querySelector<HTMLElement>('.search-suggestions');
const statusNode = dialog?.querySelector<HTMLElement>('[data-search-status]');
const bodyNode = dialog?.querySelector<HTMLElement>('[data-search-body]');
const scopeButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-search-scope]'));

const currentLang = dialog?.dataset.lang || 'zh';

const sectionLabels: Record<string, Record<string, string>> = {
  zh: { docs: '文档', blog: '博客', news: '新闻', learn: '学习', playground: '实验场', download: '下载', community: '社区', communicate: '交流', team: '团队', jobs: '工作', sponsors: '赞助', about: '语言', home: '首页' },
  en: { docs: 'Docs', blog: 'Blog', news: 'News', learn: 'Learn', playground: 'Playground', download: 'Download', community: 'Community', communicate: 'Connect', team: 'Team', jobs: 'Careers', sponsors: 'Sponsors', about: 'Language', home: 'Home' },
  ja: { docs: 'ドキュメント', blog: 'ブログ', news: 'ニュース', learn: '学ぶ', playground: 'プレイグラウンド', download: 'ダウンロード', community: 'コミュニティ', communicate: '交流', team: 'チーム', jobs: '採用', sponsors: 'スポンサー', about: '言語', home: 'ホーム' },
};

const uiStrings: Record<string, { results: string; empty: string; loading: string; error: string }> = {
  zh: { results: '条结果', empty: '没有找到相关内容，换一个关键词试试。', loading: '正在搜索…', error: '搜索索引尚未生成，请先执行生产构建。' },
  en: { results: 'results', empty: 'No results found. Try another keyword.', loading: 'Searching…', error: 'The search index is not built yet. Run the production build first.' },
  ja: { results: '件の結果', empty: '該当する内容がありません。別のキーワードをお試しください。', loading: '検索中…', error: '検索インデックスが未生成です。先に本番ビルドを実行してください。' },
};

const labels = sectionLabels[currentLang] || sectionLabels.zh;
const strings = uiStrings[currentLang] || uiStrings.zh;

let pagefind: any = null;
let pagefindFailed = false;
let pagefindPromise: Promise<any> | null = null;
let scope: 'current' | 'all' = 'current';
let results: Array<{ url: string; title: string; excerpt: string; section: string; sectionKey: string }> = [];
let selectedIndex = -1;
let searchToken = 0;
let debounceTimer: number | undefined;

function escapeHtml(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

function stripLocale(url: string): { lang: string; rest: string } {
  const clean = url.replace(/^\/+/, '');
  const first = clean.split('/')[0];
  if (first === 'en' || first === 'ja') {
    return { lang: first, rest: clean.slice(first.length + 1) };
  }
  return { lang: 'zh', rest: clean };
}

function sectionFromUrl(url: string): { key: string; label: string } {
  const { rest } = stripLocale(url);
  const first = rest.split('/')[0] || '';
  if (!first) return { key: 'home', label: labels.home };
  return { key: first, label: labels[first] || first };
}

function pathLabel(url: string): string {
  const { lang, rest } = stripLocale(url);
  const prefix = lang === 'zh' ? '' : `/${lang}`;
  return `${prefix}/${rest}`.replace(/\/+$/, '') || '/';
}

async function loadPagefind(): Promise<any> {
  if (pagefind) return pagefind;
  if (pagefindPromise) return pagefindPromise;
  pagefindPromise = (async () => {
    try {
      const moduleUrl = `${SITE.base}/pagefind/pagefind.js`;
      const module = await import(/* @vite-ignore */ moduleUrl);
      pagefind = module;
      if (typeof module.options === 'function') await module.options();
      if (typeof module.init === 'function') await module.init();
      return module;
    } catch (error) {
      pagefindFailed = true;
      throw error;
    }
  })();
  return pagefindPromise;
}

function matchesScope(url: string): boolean {
  if (scope === 'all') return true;
  const { lang } = stripLocale(url);
  return lang === currentLang;
}

function renderSuggestions() {
  if (!suggestions || !resultsHost) return;
  resultsHost.hidden = true;
  resultsHost.innerHTML = '';
  suggestions.hidden = false;
  results = [];
  selectedIndex = -1;
  if (statusNode) statusNode.textContent = '';
}

function updateSelection() {
  if (!resultsHost) return;
  const items = Array.from(resultsHost.querySelectorAll<HTMLAnchorElement>('.search-result'));
  items.forEach((item, index) => {
    item.classList.toggle('is-selected', index === selectedIndex);
    if (index === selectedIndex) item.scrollIntoView({ block: 'nearest' });
  });
}

function renderResults() {
  if (!resultsHost || !suggestions) return;
  suggestions.hidden = true;
  resultsHost.hidden = false;
  if (!results.length) {
    resultsHost.innerHTML = `<div class="search-empty"><p>${escapeHtml(strings.empty)}</p></div>`;
    return;
  }
  resultsHost.innerHTML = results
    .map((result, index) => `
      <a class="search-result${index === 0 ? ' is-selected' : ''}" href="${escapeHtml(result.url)}" data-search-result>
        <span class="search-result-icon" aria-hidden="true">${result.sectionKey === 'docs' ? '§' : result.sectionKey === 'blog' ? '✎' : result.sectionKey === 'news' ? '!' : '→'}</span>
        <span class="search-result-main">
          <span class="search-result-head">
            <span class="search-result-title">${escapeHtml(result.title)}</span>
            <span class="search-result-section">${escapeHtml(result.section)}</span>
          </span>
          <span class="search-result-path">${escapeHtml(result.pathLabel)}</span>
          <span class="search-result-excerpt">${result.excerpt}</span>
        </span>
      </a>`)
    .join('');
  selectedIndex = 0;
}

async function performSearch(rawQuery: string) {
  const query = rawQuery.trim();
  if (!query) {
    renderSuggestions();
    return;
  }
  const token = ++searchToken;
  if (statusNode) statusNode.textContent = strings.loading;
  try {
    const pf = await loadPagefind();
    const search = await pf.search(query);
    const dataList: PagefindResultData[] = await Promise.all(
      search.results.slice(0, 40).map((item: any) => item.data()),
    );
    if (token !== searchToken) return;
    const filtered = dataList.filter((item) => matchesScope(item.url));
    results = filtered.slice(0, 12).map((item) => {
      const section = sectionFromUrl(item.url);
      const rawExcerpt = item.excerpt || (item.content ? escapeHtml(item.content.slice(0, 160)) : '');
      const basePrefixed = item.url.startsWith(`${SITE.base}/`) || item.url === SITE.base
        ? item.url
        : `${SITE.base}${item.url.startsWith('/') ? item.url : `/${item.url}`}`;
      return {
        url: basePrefixed,
        title: item.meta?.title || item.url,
        excerpt: rawExcerpt,
        section: `${section.label} · ${labels[currentLang === 'zh' ? 'home' : 'home'] ? '' : ''}`.trim(),
        sectionKey: section.key,
        pathLabel: pathLabel(item.url),
      } as any;
    });
    results.forEach((result: any) => {
      result.section = result.sectionKey === 'home' ? labels.home : (labels[result.sectionKey] || result.sectionKey);
    });
    if (statusNode) statusNode.textContent = `${filtered.length} ${strings.results}`;
    renderResults();
  } catch (error) {
    if (token !== searchToken) return;
    pagefind = null;
    pagefindPromise = null;
    if (statusNode) statusNode.textContent = '';
    if (suggestions) suggestions.hidden = true;
    if (resultsHost) {
      resultsHost.hidden = false;
      resultsHost.innerHTML = `<div class="search-empty"><p>${escapeHtml(strings.error)}</p><p class="search-empty-hint">${pagefindFailed ? '' : ''}</p></div>`;
    }
  }
}

function scheduleSearch() {
  window.clearTimeout(debounceTimer);
  debounceTimer = window.setTimeout(() => performSearch(input?.value || ''), 140);
}

function openSearch() {
  if (!dialog) return;
  if (typeof dialog.showModal === 'function') {
    if (!dialog.open) dialog.showModal();
  } else {
    dialog.setAttribute('open', '');
  }
  document.body.classList.add('search-open');
  renderSuggestions();
  input?.focus();
  input?.select();
  loadPagefind().catch(() => {});
}

function closeSearch() {
  if (!dialog) return;
  if (typeof dialog.close === 'function') {
    if (dialog.open) dialog.close();
  } else {
    dialog.removeAttribute('open');
  }
  document.body.classList.remove('search-open');
}

document.querySelectorAll<HTMLElement>('[data-search-open]').forEach((trigger) => {
  trigger.addEventListener('click', openSearch);
});

dialog?.addEventListener('close', () => {
  document.body.classList.remove('search-open');
});

dialog?.addEventListener('click', (event) => {
  if (event.target === dialog) closeSearch();
});

dialog?.querySelector('[data-search-close]')?.addEventListener('click', closeSearch);

input?.addEventListener('input', scheduleSearch);

input?.addEventListener('keydown', (event) => {
  if (event.key === 'ArrowDown') {
    if (!results.length) return;
    event.preventDefault();
    selectedIndex = (selectedIndex + 1) % results.length;
    updateSelection();
  } else if (event.key === 'ArrowUp') {
    if (!results.length) return;
    event.preventDefault();
    selectedIndex = (selectedIndex - 1 + results.length) % results.length;
    updateSelection();
  } else if (event.key === 'Enter') {
    if (!results.length) return;
    event.preventDefault();
    const target = results[selectedIndex >= 0 ? selectedIndex : 0];
    if (target) {
      window.location.href = target.url;
    }
  }
});

scopeButtons.forEach((button) => {
  button.addEventListener('click', () => {
    scope = button.dataset.searchScope === 'all' ? 'all' : 'current';
    scopeButtons.forEach((item) => item.classList.toggle('is-active', item === button));
    if (input?.value.trim()) performSearch(input.value);
  });
});

document.addEventListener('keydown', (event) => {
  const isShortcut = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k';
  if (isShortcut) {
    event.preventDefault();
    if (dialog?.open) closeSearch();
    else openSearch();
    return;
  }
  if (event.key === '/' && !dialog?.open) {
    const target = event.target as HTMLElement | null;
    const editing = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
    if (!editing) {
      event.preventDefault();
      openSearch();
    }
  }
});

export {};
