// 生成站点图标与社交分享图。
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const publicDir = 'public';
const favicon = fs.readFileSync(path.join(publicDir, 'favicon.svg'));

const sizes = [
  ['favicon-32.png', 32],
  ['apple-touch-icon.png', 180],
  ['icon-192.png', 192],
  ['icon-512.png', 512],
];
for (const [name, size] of sizes) {
  await sharp(favicon).resize(size, size).png().toFile(path.join(publicDir, name));
}

const og = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="paper" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#f7f2e7"/>
      <stop offset="100%" stop-color="#ede4d2"/>
    </linearGradient>
    <pattern id="grid" width="44" height="44" patternUnits="userSpaceOnUse">
      <path d="M44 0H0V44" fill="none" stroke="#7a6448" stroke-opacity="0.08" stroke-width="1"/>
    </pattern>
  </defs>
  <rect width="1200" height="630" fill="url(#paper)"/>
  <rect width="1200" height="630" fill="url(#grid)"/>
  <circle cx="1050" cy="96" r="230" fill="#b53a2a" fill-opacity="0.06"/>
  <text x="84" y="300" font-family="'Noto Serif SC','Songti SC','SimSun','Microsoft YaHei',serif" font-size="118" font-weight="800" fill="#1c1915">雅言</text>
  <text x="90" y="356" font-family="'JetBrains Mono','Consolas',monospace" font-size="19" letter-spacing="10" fill="#8f8573">YAYAN</text>
  <text x="90" y="438" font-family="'Noto Serif SC','Songti SC','SimSun','Microsoft YaHei',serif" font-size="44" font-weight="700" fill="#b53a2a">最纯粹最标准的中文编程语言</text>
  <text x="92" y="496" font-family="'Noto Sans SC','Microsoft YaHei',sans-serif" font-size="25" fill="#6c6355">以文章的方式写程序 · 自研原生后端直出七个目标</text>
  <g transform="translate(1000 430)">
    <rect width="120" height="120" rx="24" fill="#b53a2a"/>
    <text x="60" y="86" text-anchor="middle" font-family="'Noto Serif SC','Songti SC','SimSun','Microsoft YaHei',serif" font-size="70" font-weight="800" fill="#fffaf2">雅</text>
  </g>
</svg>`;
await sharp(Buffer.from(og)).png().toFile(path.join(publicDir, 'og-image.png'));

const manifest = {
  name: '雅言 YAYAN',
  short_name: '雅言',
  description: '最纯粹最标准的中文编程语言。',
  start_url: '/yayan-website/',
  display: 'standalone',
  background_color: '#f4efe3',
  theme_color: '#b53a2a',
  icons: [
    { src: '/yayan-website/icon-192.png', sizes: '192x192', type: 'image/png' },
    { src: '/yayan-website/icon-512.png', sizes: '512x512', type: 'image/png' },
  ],
};
fs.writeFileSync(path.join(publicDir, 'site.webmanifest'), JSON.stringify(manifest, null, 2));
console.log('图标与分享图已生成');
