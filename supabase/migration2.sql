-- ============================================================
-- 迁移 2：称号系统（管理员自定义授予）
-- 执行方式：Supabase SQL Editor，或 Postgres 直连
-- ============================================================

-- 称号定义（管理员维护）
create table if not exists public.titles (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  color text not null default '#4F46E5',
  description text default '',
  created_at timestamptz not null default now()
);

-- 授予关系（一个用户可持有多枚，发布时只能展示一枚）
create table if not exists public.user_titles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title_id uuid not null references public.titles(id) on delete cascade,
  granted_at timestamptz not null default now(),
  unique (user_id, title_id)
);

-- 发布内容记录"本次展示的称号"（为空则不展示）
alter table public.posts add column if not exists title_id uuid references public.titles(id) on delete set null;
alter table public.comments add column if not exists title_id uuid references public.titles(id) on delete set null;

-- RLS
alter table public.titles enable row level security;
alter table public.user_titles enable row level security;

create policy "titles_read" on public.titles for select using (true);
create policy "titles_admin_write" on public.titles for all using (is_admin()) with check (is_admin());

create policy "user_titles_read" on public.user_titles for select using (true);
create policy "user_titles_admin_write" on public.user_titles for all using (is_admin()) with check (is_admin());

create index if not exists idx_user_titles_user on public.user_titles (user_id);
create index if not exists idx_user_titles_title on public.user_titles (title_id);

-- 评论富媒体附件（与帖子共用 post-images 桶）
alter table public.comments add column if not exists images text[] not null default '{}';
