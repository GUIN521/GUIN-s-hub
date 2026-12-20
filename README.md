# Guinsoo 的个人网站

线上地址：[losseaist.cn](https://losseaist.cn)

这是我的个人主页和博客。有首页、关于我、项目、博客、友链几个页面，另外有一个只有我能登录的后台，用来改资料、写文章、传图片。

## 用了什么

- 前台是原生 HTML / CSS / JavaScript，用 Vite 打包；文章页在构建时生成纯静态 HTML
- 文章用 Markdown 写，由 marked 渲染、DOMPurify 消毒、highlight.js 高亮
- 数据、登录和图片存储都用 Supabase；数据库开了行级权限，访客只能读到已发布的内容
- 托管在 Cloudflare Pages，推送到 main 分支会自动部署

## 本地运行

```bash
npm install
cp .env.example .env.local   # 填上 Supabase 项目地址和公钥
npm run dev                  # http://localhost:5173（后台在 /admin/）
npm run build:full           # 拉取已发布文章，生成静态页并打包到 dist/
npm run preview              # http://localhost:4173 预览打包结果
```

## 目录

- `index.html`、`about/`、`works/`、`blog/`、`links/`：前台页面
- `src/`：前台共用的脚本和样式
- `admin/`：后台管理界面（线上地址不公开，只有站长知道；本地开发时是 `/admin/`）
- `public/`：静态资源（头像、背景图、安全响应头配置）
- `scripts/build-ssg.js`：构建时生成博客静态页
- `supabase/`：数据库表结构、权限规则和部署说明

## 几点说明

- `.env.local` 不入库；Supabase 的 service_role 密钥不能放进前端或仓库
- 后台账号要登记在 Supabase 的 `admin_users` 表里，没登记的账号即使能登录也没有任何权限
