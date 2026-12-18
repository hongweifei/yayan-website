// 全站交互：主题、导航、复制、标签页、滚动显现、图表与目录高亮。

declare global {
  interface Window {
    __yayanMermaidFailed?: boolean;
  }
}

const root = document.documentElement;

/* ---------- 主题 ---------- */
function applyTheme(theme: 'light' | 'dark', persist = true) {
  root.dataset.theme = theme;
  if (persist) {
    try {
      localStorage.setItem('yayan-theme', theme);
    } catch (error) {
      // 存储不可用时仍然切换当前会话的外观。
    }
  }
  const meta = document.querySelector('meta[name="theme-color"]:not([media])');
  if (meta) meta.setAttribute('content', theme === 'dark' ? '#0f0e0c' : '#f4efe3');
  window.dispatchEvent(new CustomEvent('yayan:themechange', { detail: { theme } }));
}

document.querySelectorAll<HTMLElement>('[data-theme-toggle]').forEach((button) => {
  button.addEventListener('click', () => {
    const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    applyTheme(next);
  });
});

/* ---------- 公告条 ---------- */
const announcement = document.querySelector<HTMLElement>('[data-announcement]');
if (root.dataset.announcement === 'hidden') {
  document.body.classList.add('announcement-hidden');
}
document.querySelectorAll<HTMLElement>('[data-announcement-close]').forEach((button) => {
  button.addEventListener('click', () => {
    const key = announcement?.dataset.key || 'yayan-announcement';
    try {
      localStorage.setItem(key, '1');
    } catch (error) {
      // 忽略存储失败。
    }
    document.body.classList.add('announcement-hidden');
  });
});

/* ---------- 顶栏交互 ---------- */
const header = document.querySelector<HTMLElement>('[data-header]');
const syncHeader = () => {
  if (!header) return;
  header.classList.toggle('is-scrolled', window.scrollY > 8);
};
syncHeader();
window.addEventListener('scroll', syncHeader, { passive: true });

function closeDropdowns(except?: HTMLElement) {
  document.querySelectorAll<HTMLElement>('[data-dropdown].is-open').forEach((dropdown) => {
    if (dropdown === except) return;
    dropdown.classList.remove('is-open');
    dropdown.querySelector<HTMLElement>('[data-dropdown-toggle]')?.setAttribute('aria-expanded', 'false');
  });
}

document.querySelectorAll<HTMLElement>('[data-dropdown]').forEach((dropdown) => {
  const toggle = dropdown.querySelector<HTMLElement>('[data-dropdown-toggle]');
  if (!toggle) return;
  toggle.addEventListener('click', (event) => {
    event.stopPropagation();
    const willOpen = !dropdown.classList.contains('is-open');
    closeDropdowns(dropdown);
    dropdown.classList.toggle('is-open', willOpen);
    toggle.setAttribute('aria-expanded', String(willOpen));
  });
});

document.addEventListener('click', (event) => {
  const target = event.target as HTMLElement;
  if (!target.closest('[data-dropdown]')) closeDropdowns();
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    closeDropdowns();
    closeMobileMenu();
  }
});

/* ---------- 移动端菜单 ---------- */
const menuToggle = document.querySelector<HTMLElement>('[data-menu-toggle]');
const mobileMenu = document.querySelector<HTMLElement>('[data-mobile-menu]');

function closeMobileMenu() {
  if (!mobileMenu || !menuToggle) return;
  mobileMenu.hidden = true;
  menuToggle.setAttribute('aria-expanded', 'false');
  document.body.classList.remove('menu-open');
}

menuToggle?.addEventListener('click', () => {
  if (!mobileMenu) return;
  const willOpen = mobileMenu.hidden;
  mobileMenu.hidden = !willOpen;
  menuToggle.setAttribute('aria-expanded', String(willOpen));
  document.body.classList.toggle('menu-open', willOpen);
});

window.addEventListener('resize', () => {
  if (window.innerWidth > 1080) closeMobileMenu();
});

/* ---------- 复制 ---------- */
async function copyText(value: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch (error) {
    const area = document.createElement('textarea');
    area.value = value;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  }
}

function flashLabel(element: HTMLElement, label: string, restore: string) {
  const labelNode = element.querySelector<HTMLElement>('.copy-code-label');
  element.classList.add('is-copied');
  if (labelNode) labelNode.textContent = label;
  window.setTimeout(() => {
    element.classList.remove('is-copied');
    if (labelNode) labelNode.textContent = restore;
  }, 1600);
}

document.addEventListener('click', async (event) => {
  const target = event.target as HTMLElement;
  const copyCode = target.closest<HTMLElement>('[data-copy-code]');
  if (copyCode) {
    const block = copyCode.closest<HTMLElement>('.code-block');
    const lines = block ? Array.from(block.querySelectorAll<HTMLElement>('.line-body')) : [];
    const value = lines.length
      ? lines.map((line) => line.textContent ?? '').join('\n')
      : (copyCode.dataset.copyText || '');
    if (await copyText(value)) {
      const original = copyCode.querySelector('.copy-code-label')?.textContent || '复制';
      const copied = copyCode.dataset.copiedLabel || '已复制';
      flashLabel(copyCode, copied, original);
    }
    return;
  }
  const copyInline = target.closest<HTMLElement>('[data-copy]');
  if (copyInline) {
    const value = copyInline.dataset.copy || '';
    if (await copyText(value)) {
      const original = copyInline.dataset.label || copyInline.textContent || '';
      copyInline.classList.add('is-copied');
      const label = copyInline.querySelector<HTMLElement>('.copy-meta-label');
      const restore = label?.textContent || original;
      if (label) label.textContent = copyInline.dataset.copiedLabel || '已复制';
      window.setTimeout(() => {
        copyInline.classList.remove('is-copied');
        if (label) label.textContent = restore;
      }, 1600);
    }
    return;
  }
  const copyLink = target.closest<HTMLElement>('[data-copy-link]');
  if (copyLink) {
    if (await copyText(window.location.href)) {
      const label = copyLink.querySelector<HTMLElement>('.copy-link-label');
      const original = label?.textContent || '';
      copyLink.classList.add('is-copied');
      if (label) label.textContent = copyLink.dataset.copiedLabel || '链接已复制';
      window.setTimeout(() => {
        copyLink.classList.remove('is-copied');
        if (label) label.textContent = original;
      }, 1600);
    }
  }
});

/* ---------- 标签页 ---------- */
function activateTab(group: HTMLElement, name: string) {
  group.querySelectorAll<HTMLElement>('[data-tab]').forEach((tab) => {
    const active = tab.dataset.tab === name;
    tab.classList.toggle('is-active', active);
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
  });
  group.querySelectorAll<HTMLElement>('[data-tab-panel]').forEach((panel) => {
    const active = panel.dataset.tabPanel === name;
    panel.hidden = !active;
    panel.classList.toggle('is-active', active);
  });
}

document.querySelectorAll<HTMLElement>('[data-tabs]').forEach((group) => {
  const tabs = Array.from(group.querySelectorAll<HTMLElement>('[data-tab]'));
  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => activateTab(group, tab.dataset.tab || ''));
    tab.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
      event.preventDefault();
      const nextIndex = (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
      tabs[nextIndex].focus();
      activateTab(group, tabs[nextIndex].dataset.tab || '');
    });
  });
  const initial = group.querySelector<HTMLElement>('[data-tab].is-active')?.dataset.tab
    || tabs[0]?.dataset.tab;
  if (initial) activateTab(group, initial);
});

/* ---------- 滚动显现 ---------- */
const revealNodes = document.querySelectorAll<HTMLElement>('.reveal');
if (revealNodes.length) {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce || !('IntersectionObserver' in window)) {
    revealNodes.forEach((node) => node.classList.add('is-visible'));
  } else {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    revealNodes.forEach((node) => observer.observe(node));
  }
}

/* ---------- Mermaid 图表 ---------- */
let mermaidInstance: any = null;
let mermaidQueue: Promise<void> = Promise.resolve();

async function renderMermaid() {
  const nodes = Array.from(document.querySelectorAll<HTMLElement>('.mermaid'));
  if (!nodes.length) return;
  const dark = root.dataset.theme === 'dark';
  nodes.forEach((node) => {
    if (!node.dataset.source) node.dataset.source = node.textContent || '';
  });
  try {
    if (!mermaidInstance) {
      const module = await import('mermaid');
      mermaidInstance = module.default;
    }
    mermaidInstance.initialize({
      startOnLoad: false,
      securityLevel: 'loose',
      theme: 'base',
      fontFamily: '"Noto Sans SC Variable", "PingFang SC", "Microsoft YaHei", sans-serif',
      themeVariables: dark
        ? {
            darkMode: true,
            background: '#191815',
            primaryColor: '#241f1c',
            primaryTextColor: '#f2ecdf',
            primaryBorderColor: '#e2604a',
            lineColor: '#8e8576',
            secondaryColor: '#1d2523',
            secondaryTextColor: '#e8e1d2',
            secondaryBorderColor: '#4e7f72',
            tertiaryColor: '#1e1c18',
            tertiaryTextColor: '#e8e1d2',
            tertiaryBorderColor: '#3c3830',
            noteBkgColor: '#2a2620',
            noteTextColor: '#efe7d7',
            noteBorderColor: '#4b4438',
            fontSize: '14px',
          }
        : {
            darkMode: false,
            background: '#fbf8f1',
            primaryColor: '#f7efe1',
            primaryTextColor: '#1c1915',
            primaryBorderColor: '#b53a2a',
            lineColor: '#8c7f6b',
            secondaryColor: '#e6efe9',
            secondaryTextColor: '#1c1915',
            secondaryBorderColor: '#4c8172',
            tertiaryColor: '#f2eadb',
            tertiaryTextColor: '#1c1915',
            tertiaryBorderColor: '#c9bca5',
            noteBkgColor: '#f4e8cd',
            noteTextColor: '#1c1915',
            noteBorderColor: '#d8c294',
            fontSize: '14px',
          },
      flowchart: { curve: 'basis', padding: 16, htmlLabels: true, useMaxWidth: true },
      sequence: { useMaxWidth: true },
    });
    nodes.forEach((node) => {
      node.removeAttribute('data-processed');
      node.textContent = node.dataset.source || '';
    });
    await mermaidInstance.run({ nodes });
  } catch (error) {
    console.error('图表渲染失败', error);
    nodes.forEach((node) => {
      node.textContent = node.dataset.source || '';
      node.classList.add('is-failed');
    });
  }
}

renderMermaid();
window.addEventListener('yayan:themechange', () => {
  if (document.querySelector('.mermaid')) renderMermaid();
});

/* ---------- 文档目录高亮与阅读进度 ---------- */
const tocLinks = Array.from(document.querySelectorAll<HTMLAnchorElement>('.toc-link'));
if (tocLinks.length) {
  const targets = tocLinks
    .map((link) => {
      const id = decodeURIComponent(link.hash.slice(1));
      return { link, heading: document.getElementById(id) };
    })
    .filter((item): item is { link: HTMLAnchorElement; heading: HTMLElement } => Boolean(item.heading));

  const updateToc = () => {
    const offset = 130;
    let current = targets[0];
    for (const item of targets) {
      if (item.heading.getBoundingClientRect().top <= offset) current = item;
    }
    tocLinks.forEach((link) => link.classList.toggle('is-active', link === current?.link));
  };
  updateToc();
  window.addEventListener('scroll', updateToc, { passive: true });
}

const progress = document.querySelector<HTMLElement>('[data-reading-progress]');
if (progress) {
  const article = document.querySelector<HTMLElement>('[data-article]') || document.querySelector('.prose');
  const updateProgress = () => {
    if (!article) return;
    const rect = article.getBoundingClientRect();
    const total = rect.height - window.innerHeight * 0.6;
    const passed = Math.min(Math.max(-rect.top + 120, 0), Math.max(total, 1));
    const ratio = Math.min(Math.max(passed / Math.max(total, 1), 0), 1);
    progress.style.transform = `scaleX(${ratio})`;
  };
  updateProgress();
  window.addEventListener('scroll', updateProgress, { passive: true });
  window.addEventListener('resize', updateProgress);
}

document.querySelectorAll<HTMLElement>('[data-back-top]').forEach((button) => {
  button.addEventListener('click', (event) => {
    event.preventDefault();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
});

/* ---------- 年份与外部链接 ---------- */
document.querySelectorAll<HTMLAnchorElement>('a[href^="http"]').forEach((link) => {
  if (!link.target) {
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
  }
});
