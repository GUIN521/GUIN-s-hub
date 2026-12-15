-- 0001 schema: tables, keys, indexes, updated_at triggers.
create extension if not exists pgcrypto;

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'admin' check (role in ('admin','editor')),
  created_at timestamptz not null default now()
);

create or replace function public.is_admin() returns boolean
language sql security definer set search_path = public stable as
$$ select exists(select 1 from public.admin_users where user_id = auth.uid()) $$;
grant execute on function public.is_admin() to authenticated, anon;

create or replace function public.set_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at = now(); return new; end $$;

create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users(id) on delete set null,
  display_name text not null default 'Guinsoo',
  slogan text not null default '海的那边是什么',
  avatar_url text,
  bio_md text not null default '',
  location text,
  coords text,
  socials jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  sort int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.tags (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text not null unique,
  summary text not null default '',
  cover_url text,
  tech_tags text[] not null default '{}',
  demo_url text,
  source_url text,
  status text not null default 'draft' check (status in ('draft','published','unpublished')),
  is_featured boolean not null default false,
  sort int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.skills (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  level text not null default 'learning' check (level in ('learning','familiar','proficient')),
  category text not null default 'other',
  icon text,
  sort int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.experiences (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  kind text not null default 'education' check (kind in ('education','club','competition','self')),
  start_date date,
  end_date date,
  description text not null default '',
  sort int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid references auth.users(id) on delete set null,
  title text not null,
  slug text not null unique,
  excerpt text not null default '',
  content_md text not null default '',
  cover_url text,
  category_id uuid references public.categories(id) on delete set null,
  status text not null default 'draft' check (status in ('draft','published','unpublished')),
  is_pinned boolean not null default false,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.post_tags (
  post_id uuid not null references public.posts(id) on delete cascade,
  tag_id uuid not null references public.tags(id) on delete cascade,
  primary key (post_id, tag_id)
);

create table if not exists public.friends (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  url text not null,
  avatar_url text,
  description text not null default '',
  sort int not null default 0,
  is_visible boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.site_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.site_builds (
  id uuid primary key default gen_random_uuid(),
  triggered_by uuid references auth.users(id) on delete set null,
  trigger text not null default 'manual' check (trigger in ('publish','unpublish','manual')),
  status text not null default 'pending' check (status in ('pending','running','success','failed')),
  error text,
  deploy_url text,
  started_at timestamptz not null default now(),
  finished_at timestamptz
);

-- indexes
create index if not exists idx_posts_status_pub on public.posts (status, published_at desc);
create index if not exists idx_posts_category on public.posts (category_id);
create index if not exists idx_posts_pinned on public.posts (is_pinned) where is_pinned;
create index if not exists idx_post_tags_tag on public.post_tags (tag_id);
create index if not exists idx_projects_status on public.projects (status, sort);
create index if not exists idx_friends_visible on public.friends (is_visible, sort);
create index if not exists idx_builds_started on public.site_builds (started_at desc);

-- updated_at triggers
do $$
declare t text;
begin
  foreach t in array array['profiles','categories','tags','projects','skills','experiences','posts','friends','site_settings']
  loop
    execute format('drop trigger if exists set_updated_at on public.%I', t);
    execute format('create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()', t);
  end loop;
end $$;