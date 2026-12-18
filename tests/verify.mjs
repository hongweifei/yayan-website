// 全站验证：路由、控制台、横向溢出、主题、语言、搜索、实验场与 RSS。
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const BASE = (process.env.BASE_URL || 'http://127.0.0.1:4323/yayan-website').replace(/\/+$/, '');
const executablePath = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const routes = [
  '/', '/en/', '/ja/',
  '/about/', '/en/about/', '/ja/about/',
  '/download/', '/en/download/', '/ja/download/',
  '/learn/', '/en/learn/', '/ja/learn/',
  '/playground/', '/en/playground/', '/ja/playground/',
  '/docs/', '/en/docs/', '/ja/docs/',
  '/docs/install/', '/en/docs/install/', '/ja/docs/install/',
  '/docs/spec-08/', '/docs/spec-13/',
  '/news/', '/en/news/', '/ja/news/',
  '/news/release-0-50/', '/en/news/release-0-50/', '/ja/news/release-0-50/',
  '/news/release-0-51/', '/blog/', '/blog/why-ai-native/',
  '/community/', '/communicate/', '/team/', '/jobs/', '/sponsors/',
];

const browser = await chromium.launch({ executablePath, headless: true });
const failures = [];
const consoleErrors = [];

async function newPage(width = 1440, height = 960, theme = 'light') {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, colorScheme: theme });
  const page = await context.newPage();
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(`${page.url()} :: ${message.text()}`);
  });
  page.on('pageerror', (error) => consoleErrors.push(`${page.url()} :: pageerror ${error.message}`));
  return { context, page };
}

for (const route of routes) {
  const { context, page } = await newPage();
  const response = await page.goto(`${BASE}${route}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(200);
  if (!response || response.status() !== 200) failures.push(`${route}: HTTP ${response?.status()}`);
  const data = await page.evaluate(() => ({
    title: document.title,
    h1: document.querySelector('h1')?.textContent?.trim() || '',
    overflow: document.documentElement.scrollWidth - window.innerWidth,
    lang: document.documentElement.lang,
  }));
  if (!data.title) failures.push(`${route}: 空 title`);
  if (!data.h1) failures.push(`${route}: 缺少 h1`);
  if (data.overflow > 2) failures.push(`${route}: 横向溢出 ${data.overflow}px`);
  await context.close();
}

// 移动端横向溢出
for (const route of ['/', '/download/', '/learn/', '/playground/', '/docs/', '/about/', '/blog/']) {
  const { context, page } = await newPage(390, 844);
  await page.goto(`${BASE}${route}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(200);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (overflow > 2) failures.push(`mobile ${route}: 横向溢出 ${overflow}px`);
  await context.close();
}

// FAQ 展开项必须有答案文本
for (const route of ['/download/', '/learn/', '/sponsors/']) {
  const { context, page } = await newPage();
  await page.goto(`${BASE}${route}`, { waitUntil: 'networkidle' });
  const answer = await page.locator('.faq-item[open] p').first().innerText();
  if (answer.trim().length < 10) failures.push(`${route}: FAQ 展开项答案为空`);
  await context.close();
}

// 主题切换与持久化
{
  const { context, page } = await newPage();
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  const before = await page.evaluate(() => document.documentElement.dataset.theme);
  await page.click('[data-theme-toggle]');
  await page.waitForTimeout(200);
  const after = await page.evaluate(() => document.documentElement.dataset.theme);
  if (before === after) failures.push('主题切换无效');
  await page.reload({ waitUntil: 'networkidle' });
  const stored = await page.evaluate(() => document.documentElement.dataset.theme);
  if (stored !== after) failures.push('主题持久化失效');
  await context.close();
}

// 语言切换
{
  const { context, page } = await newPage();
  await page.goto(`${BASE}/about/`, { waitUntil: 'networkidle' });
  await page.click('.lang-switch [data-dropdown-toggle]');
  await page.click('.lang-switch .dropdown-panel a[href$="/en/about/"]');
  await page.waitForLoadState('networkidle');
  if (!page.url().includes('/en/about/')) failures.push('语言切换未跳转到 /en/about/');
  const lang = await page.evaluate(() => document.documentElement.lang);
  if (lang !== 'en') failures.push(`语言切换后 html lang=${lang}`);
  await context.close();
}

// 搜索
{
  const { context, page } = await newPage();
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  await page.click('[data-search-open]');
  await page.waitForSelector('[data-search-dialog][open]');
  await page.fill('[data-search-input]', '原生');
  await page.waitForSelector('.search-result', { timeout: 15000 }).catch(() => {});
  const results = await page.locator('.search-result').count();
  if (results === 0) failures.push('搜索“原生”没有结果');
  await page.screenshot({ path: '.cache/search.png' });
  await context.close();
}

// 实验场运行
{
  const { context, page } = await newPage();
  await page.goto(`${BASE}/playground/`, { waitUntil: 'networkidle' });
  await page.click('[data-pg-run]');
  await page.waitForTimeout(900);
  const output = await page.locator('[data-pg-output]').innerText();
  if (!output.includes('你好，世界！')) failures.push(`实验场运行输出异常：${output.slice(0, 80)}`);
  const errorCountBefore = consoleErrors.length;
  await page.click('[data-pg-example="square-sum"]');
  await page.click('[data-pg-run]');
  await page.waitForTimeout(900);
  const second = await page.locator('[data-pg-output]').innerText();
  if (!second.includes('385')) failures.push(`实验场平方和输出异常：${second.slice(0, 80)}`);
  if (consoleErrors.length > errorCountBefore) failures.push(`实验场控制台错误：${consoleErrors.slice(errorCountBefore).join(' | ')}`);
  await context.close();
}

// RSS 与 sitemap
for (const file of ['rss.xml', 'news/rss.xml', 'blog/rss.xml', 'en/rss.xml', 'ja/rss.xml', 'sitemap-index.xml', 'robots.txt']) {
  const response = await fetch(`${BASE}/${file}`);
  if (!response.ok) failures.push(`/${file}: HTTP ${response.status}`);
  if (file.endsWith('.xml')) {
    const text = await response.text();
    if (!text.includes('<rss') && !text.includes('<sitemapindex')) failures.push(`/${file}: 不是有效 XML`);
  }
}

// 截图
const shots = [
  ['/', 'home', 1440, 960, 'light'],
  ['/', 'home-dark', 1440, 960, 'dark'],
  ['/', 'home-mobile', 390, 844, 'light'],
  ['/about/', 'about', 1440, 960, 'light'],
  ['/download/', 'download', 1440, 960, 'light'],
  ['/learn/', 'learn', 1440, 960, 'light'],
  ['/playground/', 'playground', 1440, 960, 'dark'],
  ['/docs/', 'docs', 1440, 960, 'light'],
  ['/docs/spec-08/', 'spec', 1440, 960, 'light'],
  ['/news/', 'news', 1440, 960, 'light'],
  ['/news/release-0-51/', 'roadmap', 1440, 960, 'light'],
  ['/blog/', 'blog', 1440, 960, 'light'],
  ['/blog/why-ai-native/', 'blog-article', 1440, 960, 'light'],
  ['/community/', 'community', 1440, 960, 'light'],
  ['/communicate/', 'communicate', 1440, 960, 'light'],
  ['/team/', 'team', 1440, 960, 'light'],
  ['/jobs/', 'jobs', 1440, 960, 'light'],
  ['/sponsors/', 'sponsors', 1440, 960, 'light'],
  ['/en/', 'home-en', 1440, 960, 'light'],
  ['/ja/', 'home-ja', 1440, 960, 'light'],
];
fs.mkdirSync('.cache/shots', { recursive: true });
for (const [route, name, width, height, theme] of shots) {
  const { context, page } = await newPage(width, height, theme);
  await page.goto(`${BASE}${route}`, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.querySelectorAll('.reveal').forEach((node) => node.classList.add('is-visible')));
  await page.waitForTimeout(500);
  await page.screenshot({ path: `.cache/shots/${name}.png`, fullPage: true });
  await context.close();
}

await browser.close();

console.log(`路由检查：${routes.length} 个页面；控制台错误：${consoleErrors.length}`);
if (consoleErrors.length) console.log(consoleErrors.slice(0, 10).join('\n'));
if (failures.length) {
  console.log('失败项：');
  for (const failure of failures) console.log(`- ${failure}`);
  process.exitCode = 1;
} else {
  console.log('全部检查通过');
}
