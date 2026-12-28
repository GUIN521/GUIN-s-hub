# Supabase 开通与迁移指南

## 1. 建项目
1. supabase.com → Dashboard → New project（Free tier 足够个人站）。
2. Region 选离你近的（如 Northeast Asia (Tokyo) / (Seoul)）。记下数据库密码（妥善保管，勿入仓库）。

## 2. 跑迁移（按序）
SQL Editor 依次粘贴执行：
1. migrations/0001_schema.sql
2. migrations/0002_rls.sql
3. migrations/0003_storage.sql
4. migrations/0004_seed.sql
5. migrations/0005_grants.sql（基础表权限；缺它 anon 读会报 permission denied for table）
6. migrations/0006_songs.sql（音乐播放器的歌曲表、手机端上传用的 music 存储桶与权限）
7. migrations/0007_harden_admin_users.sql（收回 admin_users 表的多余写权限）
8. migrations/0008_ocean_coords.sql（首页海洋坐标存进 site_settings，带范围约束；后台「网站设置 → 首页配置」可改）
（或用 Supabase CLI `supabase db push`；本指南用 SQL Editor，无需 service_role。）
全部迁移幂等，可安全按序重跑 0001→0008。

## 3. 建管理员 + 关注册
1. Authentication → Users → Add user → 填管理员邮箱+密码 → 创建后复制该用户 UID。
2. SQL Editor：`insert into public.admin_users (user_id) values ('<UID>');`
3. Authentication → Providers / Settings → 关闭 “Allow new users to sign up”（禁止公开注册）。

## 4. 取密钥
Project Settings → API：复制 Project URL 与 anon public key。
- anon key 可公开（RLS 保护数据）；填入工作区 `.env.local`（已 gitignore）。
- **service_role key 绝不进前端/仓库**；本流程用 SQL Editor 迁移，不需要它。

## 5. 连接与权限测试
填好 `.env.local` 后：`node --preserve-symlinks scripts/test-db.mjs`
可选管理员写测试：在 `.env.local` 设 SUPABASE_ADMIN_EMAIL / SUPABASE_ADMIN_PASSWORD（仅本地测试，勿提交）。

## 权限模型摘要
- 访客(anon)：只读 published 文章/项目、可见友链、公开资料/技能/经历/设置/分类/标签。
- 管理员(authenticated + admin_users)：全部内容表增删改查 + 构建记录 + Storage 写。
- admin_users 写入仅 service_role（引导时用 SQL），杜绝自我提权。
- Storage：covers/post-images ≤2MB、avatars ≤1MB，仅 jpg/png/webp；写仅管理员。
## 发布触发链开通（GitHub Actions）
1. GitHub 建仓库并推送本仓库（含 .github/workflows/deploy.yml）。
2. GitHub → Settings → Secrets and variables → Actions：
   - Secrets：CLOUDFLARE_API_TOKEN（Cloudflare API token，Pages:Edit）、CLOUDFLARE_ACCOUNT_ID。
   - Variables：VITE_SUPABASE_URL、VITE_SUPABASE_ANON_KEY（公开安全）。
3. Cloudflare Pages 项目名 guinsoo-site（wrangler 首次部署自动创建）。
4. GitHub PAT（fine-grained：该 repo Actions read/write + Contents read）→ Supabase Edge Functions Secrets：GH_PAT、GH_OWNER、GH_REPO。
5. 部署 Edge Functions：supabase functions deploy rebuild build-status（或 Dashboard 粘贴 supabase/functions/*/index.ts）。
6. 后台发布/下架 → invoke rebuild → Actions build:full → wrangler pages deploy；构建记录页「刷新状态」回写 site_builds。
安全：GH_PAT 仅存 Edge Function secrets；CF token 仅存 GitHub secrets；service_role 仅 Supabase 运行时注入 Edge Function，不进前端/仓库；SSG 读已发布数据用公开 anon key。
