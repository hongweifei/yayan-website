// 元素截图脚本：node scripts/shot-el.mjs <url> <selector> <out.png> [light|dark] [width]
import { chromium } from 'playwright-core';

const [url, selector, output, theme = 'light', widthArg = '1440'] = process.argv.slice(2);
if (!url || !selector || !output) {
  console.error('用法：node scripts/shot-el.mjs <url> <selector> <out.png> [light|dark] [width]');
  process.exit(1);
}

const executablePath = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const browser = await chromium.launch({ executablePath, headless: true });
const context = await browser.newContext({
  viewport: { width: Number(widthArg), height: 1000 },
  deviceScaleFactor: 1,
  colorScheme: theme === 'dark' ? 'dark' : 'light',
});
const page = await context.newPage();
await page.goto(url, { waitUntil: 'networkidle' });
await page.evaluate(() => document.querySelectorAll('.reveal').forEach((node) => node.classList.add('is-visible')));
const target = page.locator(selector).first();
await target.scrollIntoViewIfNeeded();
await page.waitForTimeout(900);
await target.screenshot({ path: output });
await browser.close();
console.log(`已截图 ${selector} → ${output}`);
