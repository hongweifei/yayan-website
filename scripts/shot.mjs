// 页面截图脚本：node scripts/shot.mjs <url> <out.png> [width] [height] [light|dark] [full|viewport] [path]
import { chromium } from 'playwright-core';

const [url, output, widthArg = '1440', heightArg = '960', theme = 'light', fullArg = 'full'] = process.argv.slice(2);
if (!url || !output) {
  console.error('用法：node scripts/shot.mjs <url> <out.png> [width] [height] [light|dark] [full|viewport]');
  process.exit(1);
}

const executablePath = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const browser = await chromium.launch({ executablePath, headless: true });
const context = await browser.newContext({
  viewport: { width: Number(widthArg), height: Number(heightArg) },
  deviceScaleFactor: 1,
  colorScheme: theme === 'dark' ? 'dark' : 'light',
});
const page = await context.newPage();
const issues = [];
page.on('console', (message) => {
  if (message.type() === 'error') issues.push(`console: ${message.text()}`);
});
page.on('pageerror', (error) => issues.push(`pageerror: ${error.message}`));
await page.goto(url, { waitUntil: 'networkidle' });
if (fullArg === 'full') {
  const total = await page.evaluate(() => document.documentElement.scrollHeight);
  const step = Math.max(Number(heightArg) * 0.7, 420);
  for (let y = 0; y < total; y += step) {
    await page.evaluate((top) => window.scrollTo(0, top), y);
    await page.waitForTimeout(90);
  }
  await page.evaluate(() => window.scrollTo(0, 0));
}
await page.waitForTimeout(1000);
await page.screenshot({ path: output, fullPage: fullArg === 'full' });
await browser.close();
console.log(`已截图 ${url} → ${output}${issues.length ? `；控制台问题：${issues.join(' | ')}` : ''}`);
