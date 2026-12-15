# P7 联调与安全测试报告

日期：2026-12-15 ｜ 方法：Node 脚本 + jsdom DOM 级测试 + 真实 Supabase 往返 + Vite dev/preview 双环境 HTTP 冒烟。
运行：`node --preserve-symlinks scripts/test-all.mjs`（汇总）或单跑各脚本。

## 套件结果（全部通过）
| 套件 | 断言 | 覆盖 |
|---|---|---|
| test-markdown | 10 | Markdown 渲染：script/onerror/javascript: 清除、TOC/heading id/高亮/表格/字数/时长/unicode slug |
| test-article | 10 | jsdom 挂载文章：标题/目录/复制按钮/字数/标签/夹具标注/无 XSS 全局 |
| test-water | 6 | 环境波注入、点击涟漪、并发上限、reduced-motion 全关 |
| test-db | 8 | 真实连接：anon 读公开、anon 写被拒、草稿不可见、admin_users 不可读、管理员登录/写/删 |
| test-admin | 6 | 管理员设置 upsert 读回、技能增改删 |
| test-storage | 5 | 管理员上传→公开读 200→删除；anon 上传被拒 |
| test-posts | 9 | 草稿不可见→发布可见→slug 唯一→标签随状态→下架不可见→清理 |
| test-ssg | 10 | 发布→生成页/canonical/OG/高亮/sitemap/index→下架→页与 sitemap 移除→清理 |
| test-security | 17 | 11 表 anon 插入全拒、敏感表读拒、错误 MIME/超尺寸上传拒、XSS 变体(script/iframe/svg-onload/onerror/javascript:)清除 |
| smoke | 22 | dev 源壳 + preview 生成页全路由 200（含后台/文章模板/分类/归档/404） |

## 对照 master P7 清单
- 前台页面：smoke 全路由 ✓
- 后台登录：test-db/admin 真实登录 ✓；会话守卫 guard()=getSession+is_admin ✓
- 数据库读写：test-admin/db ✓
- 权限隔离：test-db/security（anon 全表写拒、敏感读拒）✓
- Markdown 安全：test-markdown/article/security ✓
- 图片上传：test-storage + security（类型/大小服务端 bucket 限制 + 客户端校验）✓
- 静态页面生成：test-ssg ✓
- 文章发布和下架：test-posts/ssg ✓
- 页面刷新：手动清单（admin hash 路由刷新、前台静态刷新）
- 移动端显示：手动清单 + CSS 断点 768/1079 + viewport meta ✓(代码)
- 错误处理：views fail()/toast(err) 代码 ✓ + 手动清单

## 手动验收清单（站长执行）
- [ ] 375px / 768px 视口：前台首屏场景、导航汉堡、后台侧栏收折、编辑器单列
- [ ] 后台各 hash 路由直接刷新仍正确（登录态保持）
- [ ] 主题切换刷新后保持；reduced-motion 下波纹停
- [ ] 错误密码登录 → 错误 toast；非白名单账号 → 提示
- [ ] 删除二次确认取消/确认两路径
- [ ] 上传错误类型/超尺寸 → 客户端 toast 拒绝
- [ ] 配置触发链后：发布 → Actions 运行 → 前台出现文章；下架 → 消失；构建记录状态回写

## 已知限制 / 遗留
- 仅存在管理员账号，未做「非管理员 authenticated 写被拒」实测（RLS is_admin 门经代码+anon 测试佐证）；如需可建临时普通账号补测。
- 触发链端到端待站长配置 GitHub/Cloudflare/Edge Function secrets（见 supabase/README.md）。
- admin chunk ~251KB(gzip 67KB)、markdown chunk ~258KB(gzip 85KB)：后台/编辑器专用可接受；P8 后可评估按需语言包与拆包。
- blog/_dev 为开发夹具：noindex 且不在 sitemap；生产可保留作自检或移除。

## 结论
自动化 10 套件全过（ALL TESTS OK）。P7 自动化部分完成；手动清单与触发链配置待站长执行后进入 P8 部署。