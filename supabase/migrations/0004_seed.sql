-- 0004 seed: default settings + three blog categories. Idempotent.
insert into public.site_settings (key, value) values
  ('site_name', '"Guinsoo"'::jsonb),
  ('slogan', '"海的那边是什么"'::jsonb),
  ('copyright', '"© Guinsoo · 保留所有权利"'::jsonb),
  ('beian', '""'::jsonb),
  ('socials', '[{"kind":"github","url":""},{"kind":"email","url":""}]'::jsonb),
  ('friend_apply', '"站名 / 网址 / 头像 / 一句话简介，发送至首页圆形图标。"'::jsonb),
  ('now_block', '""'::jsonb)
on conflict (key) do nothing;

insert into public.categories (slug, name, sort) values
  ('security', '安全 · CTF', 1),
  ('notes', '编程笔记', 2),
  ('essay', '随笔', 3)
on conflict (slug) do nothing;