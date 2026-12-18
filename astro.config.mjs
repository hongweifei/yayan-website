import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://hongweifei.github.io',
  base: '/yayan-website',
  trailingSlash: 'always',
  build: {
    format: 'directory',
  },
  integrations: [
    sitemap({
      i18n: {
        defaultLocale: 'zh',
        locales: {
          zh: 'zh-CN',
          en: 'en',
          ja: 'ja',
        },
      },
    }),
  ],
  markdown: {
    syntaxHighlight: false,
  },
  vite: {
    server: {
      fs: {
        allow: ['..'],
      },
    },
  },
});
