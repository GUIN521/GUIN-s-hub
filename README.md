# Guinsoo 个人网站

个人展示前台（SSG 静态）+ 私有管理后台（SPA）+ Supabase 数据层。
需求基线：docs/PRD.md；设计基线：docs/DESIGN.md。

## 本地运行
```bash
npm install
npm run dev      # http://localhost:5173 （后台 /admin/）
npm run build    # 产出 dist/
npm run preview  # http://localhost:4173 预览构建产物
```

## 目录
- index.html / src/styles / src/js：前台外壳与共享模块（主题、导航）
- admin/：后台 SPA（hash 路由 + 会话守卫占位，Auth 于 P4 接入）
- public/：静态资源（favicon 等）
- docs/：PRD、设计规范、示意图与生成脚本
- scripts/build-ssg.js：SSG 构建引擎（P6 落地）

## 环境
复制 .env.example 为 .env.local，P4 填入 Supabase URL 与 anon key。
service_role key 绝不进入前端或仓库。

## 阶段
P0/P1 已确认；当前 P2 骨架。P3 前台 → P4 数据库/认证 → P5 后台 → P6 CMS+SSG → P7 测试 → P8 部署 → P9 验收。