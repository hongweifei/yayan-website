// 构建期内容管线：把语言规范、指南、新闻、博客与示例统一渲染为站点可消费的 JSON。
// 内容源全部位于本仓库 content/ 目录，每次构建前运行。

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import matter from 'gray-matter';
import MarkdownIt from 'markdown-it';
import { highlightBlock } from '../src/lib/highlight.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CONTENT_DIR = path.join(ROOT, 'content');
const OUT_FILE = path.join(ROOT, 'src', 'generated', 'content.json');
const LANGS = ['zh', 'en', 'ja'];

const md = new MarkdownIt({
  html: true,
  linkify: true,
  breaks: false,
  typographer: false,
});

function slugifyHeading(text) {
  const cleaned = text
    .trim()
    .toLowerCase()
    .replace(/[`*_~]/g, '')
    .replace(/[\s\u3000]+/g, '-')
    .replace(/[^\p{L}\p{N}-]/gu, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return cleaned || 'section';
}

function resetEnv(env) {
  env.headings = [];
  env.headingCounts = new Map();
}

md.renderer.rules.heading_open = (tokens, idx, options, env) => {
  const token = tokens[idx];
  const level = Number(token.tag.slice(1));
  const inline = tokens[idx + 1];
  const text = (inline?.children || [])
    .filter((child) => child.type === 'text' || child.type === 'code_inline')
    .map((child) => child.content)
    .join('')
    .trim();
  const numeric = text.match(/^(\d+(?:\.\d+)*)\b/);
  let id;
  if (numeric) {
    id = `s${numeric[1].replaceAll('.', '-')}`;
  } else {
    const base = slugifyHeading(text);
    const count = env.headingCounts.get(base) || 0;
    env.headingCounts.set(base, count + 1);
    id = count === 0 ? base : `${base}-${count + 1}`;
  }
  token.attrSet('id', id);
  env.headings.push({ id, text, level });
  return `<h${level} id="${id}" class="md-heading">`;
};

md.renderer.rules.heading_close = (tokens, idx, options, env) => {
  const level = Number(tokens[idx].tag.slice(1));
  const heading = env.headings[env.headings.length - 1];
  const anchor = heading ? `<a class="heading-anchor" href="#${heading.id}" aria-hidden="true" tabindex="-1">#</a>` : '';
  return `${anchor}</h${level}>\n`;
};

md.renderer.rules.fence = (tokens, idx) => {
  const token = tokens[idx];
  const lang = (token.info || '').trim().split(/\s+/)[0] || 'text';
  return highlightBlock(token.content.replace(/\n$/, ''), lang) + '\n';
};

md.renderer.rules.code_inline = (tokens, idx) => {
  const token = tokens[idx];
  const content = md.utils.escapeHtml(token.content);
  return `<code class="inline-code">${content}</code>`;
};

md.renderer.rules.table_open = () => '<div class="table-scroll"><table>\n';
md.renderer.rules.table_close = () => '</table></div>\n';

md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
  const token = tokens[idx];
  const href = token.attrGet('href') || '';
  if (/^https?:\/\//.test(href)) {
    token.attrSet('target', '_blank');
    token.attrSet('rel', 'noopener noreferrer');
  }
  return self.renderToken(tokens, idx, options);
};

function linkSpecReferences(html) {
  const parts = html.split(/(<[^>]+>)/g);
  let insideAnchor = 0;
  return parts
    .map((part) => {
      if (part.startsWith('<')) {
        if (/^<a\b/i.test(part)) insideAnchor += 1;
        if (/^<\/a\b/i.test(part)) insideAnchor = Math.max(0, insideAnchor - 1);
        return part;
      }
      if (insideAnchor > 0) return part;
      return part.replace(/见\s*(\d+(?:\.\d+)*)\s*节/g, (match, num) => {
        const id = `s${num.replaceAll('.', '-')}`;
        return `<a class="xref" href="#${id}">${match}</a>`;
      });
    })
    .join('');
}

function renderMarkdown(source, { linkRefs = false } = {}) {
  const env = {};
  resetEnv(env);
  let html = md.render(source, env);
  if (linkRefs) html = linkSpecReferences(html);
  // 规范只有中文权威版本；其他语言的文档链接一律回到中文规范页。
  html = html.replaceAll('/en/docs/spec-', '/docs/spec-').replaceAll('/ja/docs/spec-', '/docs/spec-');
  // 站点部署在 GitHub Pages 项目子路径下，正文中的站内链接统一补上基础路径。
  html = html.replace(/(href|src)="(\/(?!\/)[^"]*)"/g, (match, attr, url) => {
    if (url === '/yayan-website' || url.startsWith('/yayan-website/')) return match;
    return `${attr}="/yayan-website${url}"`;
  });
  return { html, headings: env.headings };
}

function buildToc(headings, maxLevel = 3) {
  return headings
    .filter((h) => h.level >= 3 && h.level <= maxLevel)
    .map((h) => ({ id: h.id, text: h.text, level: h.level }));
}

function countWords(text) {
  const cjk = (text.match(/[\u3400-\u9fff\u3040-\u30ff]/g) || []).length;
  const latin = (text.replace(/[\u3400-\u9fff\u3040-\u30ff]/g, ' ').match(/[A-Za-z0-9]+/g) || []).length;
  return cjk + latin;
}

function estimateReadingTime(text) {
  const minutes = Math.max(1, Math.ceil(countWords(text) / 320));
  return minutes;
}

function readMarkdownFile(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
  const parsed = matter(raw);
  return { data: parsed.data || {}, body: parsed.content.trim() };
}

function normalizeDate(value) {
  if (!value) return '';
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}

function localizedUrl(lang, sectionPath) {
  const clean = sectionPath.replace(/^\/+|\/+$/g, '');
  const base = clean ? `/${clean}/` : '/';
  return lang === 'zh' ? base : `/${lang}${base}`;
}

function loadCollection(section) {
  const byLang = { zh: [], en: [], ja: [] };
  for (const lang of LANGS) {
    const dir = path.join(CONTENT_DIR, section, lang);
    if (!fs.existsSync(dir)) continue;
    const files = fs.readdirSync(dir).filter((name) => name.endsWith('.md')).sort();
    for (const file of files) {
      const slug = file.replace(/\.md$/, '');
      const { data, body } = readMarkdownFile(path.join(dir, file));
      if (!data.title) throw new Error(`缺少 title：${section}/${lang}/${file}`);
      if (!data.date) throw new Error(`缺少 date：${section}/${lang}/${file}`);
      if (!data.summary) throw new Error(`缺少 summary：${section}/${lang}/${file}`);
      const versionSlug = slug.match(/^release-(\d+)-(\d+)$/);
      if (section === 'news' && versionSlug) {
        const expected = `${versionSlug[1]}.${versionSlug[2]}`;
        if (!String(data.title).includes(expected)) {
          throw new Error(`发布稿标题版本与文件名不一致：${section}/${lang}/${file} 应包含 ${expected}`);
        }
      }
      const { html, headings } = renderMarkdown(body);
      byLang[lang].push({
        slug,
        lang,
        section,
        title: String(data.title),
        summary: String(data.summary),
        date: normalizeDate(data.date),
        category: String(data.category || (section === 'news' ? 'release' : 'engineering')),
        tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
        author: String(data.author || '雅言团队'),
        cover: String(data.cover || 'ink'),
        featured: Boolean(data.featured),
        readingTime: estimateReadingTime(body),
        html,
        toc: buildToc(headings, 3),
        url: localizedUrl(lang, `${section}/${slug}`),
      });
    }
    byLang[lang].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.slug.localeCompare(b.slug)));
  }
  return byLang;
}

function loadDocs() {
  const byLang = { zh: [], en: [], ja: [] };
  for (const lang of LANGS) {
    const dir = path.join(CONTENT_DIR, 'docs', lang);
    if (!fs.existsSync(dir)) continue;
    const files = fs.readdirSync(dir).filter((name) => name.endsWith('.md')).sort();
    for (const file of files) {
      const slug = file.replace(/\.md$/, '');
      const { data, body } = readMarkdownFile(path.join(dir, file));
      if (!data.title) throw new Error(`缺少 title：docs/${lang}/${file}`);
      if (!data.description) throw new Error(`缺少 description：docs/${lang}/${file}`);
      if (!data.group) throw new Error(`缺少 group：docs/${lang}/${file}`);
      const { html, headings } = renderMarkdown(body);
      byLang[lang].push({
        slug,
        lang,
        section: 'docs',
        title: String(data.title),
        description: String(data.description),
        group: String(data.group),
        order: Number(data.order ?? 100),
        updated: normalizeDate(data.updated),
        readingTime: estimateReadingTime(body),
        html,
        toc: buildToc(headings, 3),
        url: localizedUrl(lang, `docs/${slug}`),
      });
    }
    byLang[lang].sort((a, b) => a.order - b.order || a.slug.localeCompare(b.slug));
  }
  return byLang;
}

function loadSpec() {
  const file = path.join(CONTENT_DIR, 'spec', '语言规范.md');
  if (!fs.existsSync(file)) throw new Error('缺少 content/spec/语言规范.md');
  const raw = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
  const versionMatch = raw.match(/版本：\s*([0-9.]+)/);
  const version = versionMatch ? versionMatch[1] : '';
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const chapters = [];
  let current = null;
  for (const line of lines) {
    const match = line.match(/^##\s+(\d+)\.\s*(.+?)\s*$/);
    if (match) {
      if (current) chapters.push(current);
      current = { number: match[1], title: match[2], lines: [] };
    } else if (current) {
      current.lines.push(line);
    }
  }
  if (current) chapters.push(current);

  return chapters.map((chapter) => {
    const number = Number(chapter.number);
    const slug = `spec-${String(number).padStart(2, '0')}`;
    const { html, headings } = renderMarkdown(chapter.lines.join('\n').trim(), { linkRefs: true });
    const toc = buildToc(headings, 3);
    const plain = chapter.lines.join(' ').replace(/[#`*|>-]/g, ' ').replace(/\s+/g, ' ').trim();
    return {
      slug,
      number: chapter.number,
      title: chapter.title,
      html,
      toc,
      lead: plain.slice(0, 180),
      readingTime: estimateReadingTime(plain),
      url: `/docs/${slug}/`,
    };
  }).map((item) => ({ ...item, version }));
}

function loadExamples() {
  const dir = path.join(CONTENT_DIR, 'examples');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((name) => name.endsWith('.雅')).sort().map((file) => {
    const code = fs.readFileSync(path.join(dir, file), 'utf8').replace(/^\uFEFF/, '').trimEnd();
    const firstLine = code.split('\n')[0] || '';
    const description = firstLine.match(/^[“"](.+?)[。.]?[”"]$/)?.[1] || '';
    return { file, name: file.replace(/\.雅$/, ''), code, description };
  });
}

function loadStats() {
  const file = path.join(CONTENT_DIR, 'stats.json');
  if (!fs.existsSync(file)) return {};
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

const content = {
  spec: loadSpec(),
  docs: loadDocs(),
  news: loadCollection('news'),
  blog: loadCollection('blog'),
  examples: loadExamples(),
  stats: loadStats(),
  generatedAt: new Date().toISOString(),
};

fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
fs.writeFileSync(OUT_FILE, JSON.stringify(content), 'utf8');

const counts = {
  spec: content.spec.length,
  docs: LANGS.map((l) => `${l}:${content.docs[l].length}`).join(' '),
  news: LANGS.map((l) => `${l}:${content.news[l].length}`).join(' '),
  blog: LANGS.map((l) => `${l}:${content.blog[l].length}`).join(' '),
  examples: content.examples.length,
};
console.log('内容构建完成', JSON.stringify(counts));
