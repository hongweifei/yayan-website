# 雅言官网

雅言编程语言的官方站点，独立仓库，基于 Astro 构建的静态网站。

## 开发

```sh
npm install
npm run dev
```

开发前会先执行内容管线 `scripts/build-content.mjs`，读取 `content/` 下的语言规范、指南、新闻、博客与示例，生成 `src/generated/content.json`。

## 构建

```sh
npm run build
```

构建依次执行内容管线、Astro 静态构建、RSS 与 robots 生成（`scripts/postbuild.mjs`）以及 Pagefind 全站搜索索引。产物位于 `dist/`。

## 内容

- `content/spec/语言规范.md`：语言规范原文，正文按章节渲染为文档页。
- `content/docs/<lang>/*.md`：指南，frontmatter 需包含 `title`、`description`、`group`、`order`、`updated`。
- `content/news/<lang>/*.md` 与 `content/blog/<lang>/*.md`：新闻与博客，frontmatter 需包含 `title`、`summary`、`date`、`category`、`tags`、`author`、`cover`。
- `content/examples/*.雅`：示例库与学习页使用的真实源码。

## 验证

```sh
npm run build
npm run preview -- --port 4323
BASE_URL=http://127.0.0.1:4323 npm run verify
```

`tests/verify.mjs` 检查三语路由、页面标题与主标题、控制台错误、桌面与移动端横向溢出、主题切换、语言切换、搜索、实验场运行、RSS、robots 与 sitemap，并输出各页面截图到 `.cache/shots`。

## 上线

站点由 GitHub Actions 自动构建并部署到 GitHub Pages：

- 仓库：<https://github.com/hongweifei/yayan-website>
- 访问地址：<https://hongweifei.github.io/yayan-website/>
- 推送 `main` 分支后，`.github/workflows/deploy.yml` 会安装依赖、执行 `npm run build`，并发布 `dist/` 到 Pages。
- 站点部署在项目子路径 `/yayan-website` 下；`src/data/site.ts` 的 `SITE.origin`、`SITE.base`、`astro.config.mjs` 的 `site`/`base` 以及 `scripts/postbuild.mjs` 的基础路径保持一致。改为独立自定义域名时，把 `base` 调整为根路径并同步这三处。

## 结构

- `src/pages/[...slug].astro`：全部静态路由，按页面类型分发。
- `src/components/pages/`：各页面组件。
- `src/i18n/messages/{zh,en,ja}/`：站点文案。
- `src/styles/`：设计变量、基础样式、站点骨架、首页、内容页与实验场样式。
- `src/scripts/playground/`：浏览器端雅言子集解释器与实验场交互。
- `scripts/`：内容管线、静态资源生成、构建后处理与截图工具。
