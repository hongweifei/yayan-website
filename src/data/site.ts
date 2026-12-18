export type Lang = 'zh' | 'en' | 'ja';

export const LANGS: Lang[] = ['zh', 'en', 'ja'];

export const LANG_META: Record<Lang, { label: string; short: string; htmlLang: string; dir: 'ltr' }> = {
  zh: { label: '中文', short: '中', htmlLang: 'zh-CN', dir: 'ltr' },
  en: { label: 'English', short: 'EN', htmlLang: 'en', dir: 'ltr' },
  ja: { label: '日本語', short: '日', htmlLang: 'ja', dir: 'ltr' },
};

export const SITE = {
  name: '雅言',
  latin: 'YAYAN',
  origin: 'https://hongweifei.github.io',
  base: '/yayan-website',
  url: 'https://hongweifei.github.io/yayan-website',
  version: '0.50',
  devVersion: '0.51',
  releaseDate: '2026-12-16',
  license: '开源语言项目',
  github: 'https://github.com/hongweifei/yayan',
  gitee: 'https://gitee.com/hongweifei/ya-language',
  releases: 'https://github.com/hongweifei/yayan/releases',
  sponsors: 'https://github.com/sponsors/hongweifei',
  description: '雅言是一门以自然语言文章体书写的通用编程语言，是最自然、最原生、最 AI 原生的中文编程语言。',
};

export interface NavItem {
  key: string;
  path: string;
}

export const PRIMARY_NAV: NavItem[] = [
  { key: 'about', path: 'about/' },
  { key: 'docs', path: 'docs/' },
  { key: 'learn', path: 'learn/' },
  { key: 'playground', path: 'playground/' },
  { key: 'download', path: 'download/' },
  { key: 'blog', path: 'blog/' },
  { key: 'community', path: 'community/' },
];

export const MORE_NAV: NavItem[] = [
  { key: 'news', path: 'news/' },
  { key: 'communicate', path: 'communicate/' },
  { key: 'team', path: 'team/' },
  { key: 'jobs', path: 'jobs/' },
  { key: 'sponsors', path: 'sponsors/' },
];

export interface TargetInfo {
  id: string;
  os: string;
  arch: string;
  format: string;
  baremetal?: boolean;
}

export const TARGETS: TargetInfo[] = [
  { id: 'windows-x86_64', os: 'Windows', arch: 'x86_64', format: 'PE32+' },
  { id: 'windows-aarch64', os: 'Windows', arch: 'aarch64', format: 'PE32+' },
  { id: 'linux-x86_64', os: 'Linux', arch: 'x86_64', format: 'ELF64' },
  { id: 'linux-aarch64', os: 'Linux', arch: 'aarch64', format: 'ELF64' },
  { id: 'macos-x86_64', os: 'macOS', arch: 'x86_64', format: 'Mach-O 64' },
  { id: 'macos-arm64', os: 'macOS', arch: 'aarch64', format: 'Mach-O 64' },
  { id: 'baremetal', os: '裸机', arch: 'x86_64', format: 'ELF64', baremetal: true },
];

export const DOWNLOADS = {
  // 当前可用的原生开发快照：由主线原生后端构建，直接生成目标平台可执行文件。
  windows: {
    version: '0.51',
    channel: 'dev',
    file: 'yayan-0.51-dev-windows-x86_64.zip',
    url: `${SITE.base}/downloads/yayan-0.51-dev-windows-x86_64.zip`,
    sha256: '41c14deceabb5bade4d8510cdb60b10fd7c99935b2248147f18cbec8d454f3d7',
    shaUrl: `${SITE.base}/downloads/yayan-0.51-dev-windows-x86_64.zip.sha256`,
    size: '1.13 MB',
    sizeBytes: 1185681,
  },
};

export const REPO_STATS = {
  sourceFiles: 185,
  testFiles: 76,
  examples: 31,
  stdlibModules: 3,
  runtimeFiles: 31,
  targets: 7,
  frontends: 3,
  versions: 17,
};

export const DOC_GROUPS = ['getting-started', 'language', 'tooling', 'internals', 'reference', 'spec'] as const;

export function normalizeLang(value: string | undefined | null): Lang {
  return value === 'en' || value === 'ja' ? value : 'zh';
}

/** 给站点内以 `/` 开头的公共资源路径加上部署子路径。 */
export function assetPath(path: string): string {
  const clean = path.startsWith('/') ? path : `/${path}`;
  return clean.startsWith(`${SITE.base}/`) ? clean : `${SITE.base}${clean}`;
}

export function rssPath(lang: Lang, section?: 'news' | 'blog'): string {
  const prefix = lang === 'zh' ? '' : `${lang}/`;
  return `${SITE.base}/${prefix}${section ? `${section}/` : ''}rss.xml`;
}

export function localizePath(lang: Lang, path: string): string {
  const [rawPath, ...hashParts] = path.split('#');
  const clean = rawPath.replace(/^\/+|\/+$/g, '');
  const hash = hashParts.length ? `#${hashParts.join('#')}` : '';
  // 语言规范只有中文权威版本，三种语言的文档统一链接到中文规范页。
  if (clean.startsWith('docs/spec-')) {
    return `${SITE.base}/${clean}/${hash}`;
  }
  const base = clean ? `/${clean}/` : '/';
  return `${SITE.base}${lang === 'zh' ? base : `/${lang}${base}`}${hash}`;
}

export function stripLocale(pathname: string): { lang: Lang; rest: string } {
  const clean = pathname.replace(/^\/+/, '');
  const first = clean.split('/')[0];
  if (first === 'en' || first === 'ja') {
    return { lang: first, rest: clean.slice(first.length + 1).replace(/^\/+/, '') };
  }
  return { lang: 'zh', rest: clean };
}

export function swapLocaleInPath(pathname: string, target: Lang): string {
  const { rest } = stripLocale(pathname);
  const clean = rest.replace(/\/+$/g, '');
  return localizePath(target, clean);
}

export function formatDate(date: string, lang: Lang): string {
  if (!date) return '';
  const [y, m, d] = date.split('-').map(Number);
  if (!y || !m || !d) return date;
  if (lang === 'zh') return `${y} 年 ${m} 月 ${d} 日`;
  if (lang === 'ja') return `${y} 年 ${m} 月 ${d} 日`;
  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  return `${months[m - 1]} ${d}, ${y}`;
}

export function formatShortDate(date: string, lang: Lang): string {
  if (!date) return '';
  const [y, m, d] = date.split('-').map(Number);
  if (lang === 'en') return `${String(m).padStart(2, '0')}/${String(d).padStart(2, '0')}/${y}`;
  return `${y}.${String(m).padStart(2, '0')}.${String(d).padStart(2, '0')}`;
}
