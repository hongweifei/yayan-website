// 构建后处理：RSS 订阅、robots.txt 与站点索引辅助文件。
import fs from 'node:fs';
import path from 'node:path';
import content from '../src/generated/content.json' with { type: 'json' };

const ORIGIN = 'https://hongweifei.github.io';
const BASE_PATH = '/yayan-website';
const SITE = `${ORIGIN}${BASE_PATH}`;
const dist = 'dist';
const langs = ['zh', 'en', 'ja'];

function escapeXml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function rfc822(date) {
  return new Date(`${date}T00:00:00+08:00`).toUTCString();
}

function feedXml(items, { title, description, link, self, lang }) {
  const itemsXml = items.map((item) => `    <item>
      <title>${escapeXml(item.title)}</title>
      <link>${ORIGIN}${BASE_PATH}${item.url}</link>
      <guid isPermaLink="true">${ORIGIN}${BASE_PATH}${item.url}</guid>
      <pubDate>${rfc822(item.date)}</pubDate>
      <description>${escapeXml(item.summary)}</description>
      <category>${escapeXml(item.category)}</category>
    </item>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escapeXml(title)}</title>
    <link>${ORIGIN}${link}</link>
    <description>${escapeXml(description)}</description>
    <language>${lang === 'zh' ? 'zh-CN' : lang}</language>
    <lastBuildDate>${rfc822(items[0]?.date || '2026-12-18')}</lastBuildDate>
    <atom:link href="${ORIGIN}${self}" rel="self" type="application/rss+xml" />
${itemsXml}
  </channel>
</rss>
`;
}

function writeFeed(file, xml) {
  const target = path.join(dist, file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, xml, 'utf8');
}

const feedTitles = {
  zh: { all: '雅言 · 新闻与博客', news: '雅言 · 新闻与发布', blog: '雅言 · 技术博客' },
  en: { all: 'Yayan · News and Blog', news: 'Yayan · News and Releases', blog: 'Yayan · Blog' },
  ja: { all: '雅言 · ニュースとブログ', news: '雅言 · ニュースとリリース', blog: '雅言 · ブログ' },
};
const feedDescriptions = {
  zh: '雅言版本发布、语言设计与工程实践。',
  en: 'Yayan releases, language design and engineering notes.',
  ja: '雅言のリリース、言語設計、エンジニアリング記事。',
};

for (const lang of langs) {
  const prefix = lang === 'zh' ? '' : `${lang}/`;
  const langFeeds = feedTitles[lang];
  const news = content.news[lang] || [];
  const blog = content.blog[lang] || [];
  const all = [...news, ...blog].sort((a, b) => (a.date < b.date ? 1 : -1));
  const writeSection = (file, items, title, link) => {
    writeFeed(file, feedXml(items, { title, description: feedDescriptions[lang], link, self: `${BASE_PATH}/${file}`, lang }));
  };
  writeSection(`${prefix}rss.xml`, all, langFeeds.all, `${BASE_PATH}/${prefix}`);
  writeSection(`${prefix}news/rss.xml`, news, langFeeds.news, `${BASE_PATH}/${prefix}news/`);
  writeSection(`${prefix}blog/rss.xml`, blog, langFeeds.blog, `${BASE_PATH}/${prefix}blog/`);
}
writeFeed('feed.xml', fs.readFileSync(path.join(dist, 'rss.xml'), 'utf8'));

fs.writeFileSync(path.join(dist, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap-index.xml\n`, 'utf8');

console.log('RSS、robots 与站点辅助文件已生成');
