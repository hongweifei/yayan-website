import type { Lang } from '../data/site';

type Dict = Record<string, any>;

const modules = import.meta.glob('./messages/*/*.json', { eager: true, import: 'default' }) as Record<string, Dict>;

function isObject(value: unknown): value is Dict {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function deepMerge(base: Dict, override: Dict): Dict {
  const result: Dict = { ...base };
  for (const [key, value] of Object.entries(override)) {
    if (isObject(value) && isObject(result[key])) {
      result[key] = deepMerge(result[key], value);
    } else {
      result[key] = value;
    }
  }
  return result;
}

export function getMessages(lang: Lang, page: string): Dict {
  const fallback = (modules[`./messages/zh/${page}.json`] || {}) as Dict;
  if (lang === 'zh') return fallback;
  const localized = (modules[`./messages/${lang}/${page}.json`] || {}) as Dict;
  return deepMerge(fallback, localized);
}

export function getCommon(lang: Lang): Dict {
  return getMessages(lang, 'common');
}

export function getPage(lang: Lang, page: string): Dict {
  return getMessages(lang, page);
}

/** 取嵌套文案；缺失时回退到中文文案，仍然缺失则返回键名。 */
export function text(dict: Dict, path: string): string {
  const value = path.split('.').reduce<any>((current, key) => (current == null ? undefined : current[key]), dict);
  return typeof value === 'string' ? value : path;
}
