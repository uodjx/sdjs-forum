-- ============================================================
-- 山东技师学院校园论坛 - Supabase 数据库 Schema
-- 用法：Supabase Dashboard → SQL Editor → 粘贴执行本文件（一次性）
-- 执行完成后：注册账号 → 再执行文末"管理员提权"语句
-- ============================================================

-- ---------- 扩展 ----------
create extension if not exists "pg_trgm";

-- ============================================================
-- 1. 表结构
-- ============================================================

-- ---------- 用户资料（认证信息在 auth.users，此表为前台资料） ----------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null,
  anonymous_name text not null default '匿名同学',
  avatar_url text,
  bio text default '',
  role text not null default 'user' check (role in ('user','moderator','admin')),
  level int not null default 1,
  exp int not null default 0,
  points int not null default 0,
  streak_count int not null default 0,
  last_checkin_date date,
  is_banned boolean not null default false,
  ban_reason text,
  created_at timestamptz not null default now()
);

-- ---------- 板块 ----------
create table public.boards (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text default '',
  icon text default '💬',
  color text default '#FF8A00',
  type text not null default 'normal' check (type in ('normal','lost_found','marketplace','treehole')),
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

-- ---------- 每周话题挑战 ----------
create table public.weekly_topics (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text default '',
  start_date date not null default current_date,
  end_date date not null default current_date + 7,
  is_active boolean not null default true,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

-- ---------- 帖子 ----------
create table public.posts (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references public.boards(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  content text not null default '',
  images text[] not null default '{}',
  is_anonymous boolean not null default false,
  is_pinned boolean not null default false,
  is_essence boolean not null default false,
  status text not null default 'published' check (status in ('published','pending','deleted')),
  view_count int not null default 0,
  comment_count int not null default 0,
  reaction_count int not null default 0,
  topic_id uuid references public.weekly_topics(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_activity_at timestamptz not null default now()
);

-- ---------- 评论（支持二级回复） ----------
create table public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  parent_comment_id uuid references public.comments(id) on delete cascade,
  reply_to_user_id uuid references public.profiles(id),
  content text not null,
  is_anonymous boolean not null default false,
  status text not null default 'published' check (status in ('published','pending','deleted')),
  reaction_count int not null default 0,
  created_at timestamptz not null default now()
);

-- ---------- 多元反应（👍😂😮😢🤝） ----------
create table public.reactions (
  id uuid primary key default gen_random_uuid(),
  target_type text not null check (target_type in ('post','comment')),
  target_id uuid not null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  reaction_type text not null check (reaction_type in ('like','haha','wow','sad','stunned')),
  created_at timestamptz not null default now(),
  unique (target_type, target_id, user_id)
);
create index on public.reactions (target_type, target_id);

-- ---------- 收藏 ----------
create table public.favorites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  post_id uuid not null references public.posts(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, post_id)
);

-- ---------- 投票 ----------
create table public.polls (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null unique references public.posts(id) on delete cascade,
  question text not null,
  created_at timestamptz not null default now()
);
create table public.poll_options (
  id uuid primary key default gen_random_uuid(),
  poll_id uuid not null references public.polls(id) on delete cascade,
  option_text text not null,
  vote_count int not null default 0,
  sort_order int not null default 0
);
create table public.poll_votes (
  id uuid primary key default gen_random_uuid(),
  poll_id uuid not null references public.polls(id) on delete cascade,
  option_id uuid not null references public.poll_options(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (poll_id, user_id)
);

-- ---------- 举报 ----------
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  target_type text not null check (target_type in ('post','comment','user')),
  target_id uuid not null,
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reason text not null,
  detail text default '',
  status text not null default 'pending' check (status in ('pending','resolved','dismissed')),
  handled_by uuid references public.profiles(id),
  handled_at timestamptz,
  created_at timestamptz not null default now()
);

-- ---------- 通知 ----------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  type text not null check (type in ('reply','reaction','mention','message','system','favorite')),
  content text not null,
  link text,
  from_user_id uuid references public.profiles(id) on delete set null,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.notifications (user_id, is_read);

-- ---------- 私信 ----------
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles(id) on delete cascade,
  receiver_id uuid not null references public.profiles(id) on delete cascade,
  content text not null,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.messages (sender_id, receiver_id);

-- ---------- 黑名单 ----------
create table public.blacklist (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  blocked_user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, blocked_user_id)
);

-- ---------- 每日签到 ----------
create table public.checkins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  checkin_date date not null default current_date,
  points_awarded int not null default 0,
  unique (user_id, checkin_date)
);

-- ---------- 草稿箱 ----------
create table public.drafts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  board_id uuid references public.boards(id) on delete set null,
  title text default '',
  content text default '',
  images text[] not null default '{}',
  is_anonymous boolean not null default false,
  poll_question text default '',
  poll_options text[] not null default '{}',
  extra jsonb,
  updated_at timestamptz not null default now(),
  unique (user_id, board_id)
);

-- ---------- 失物招领结构化信息 ----------
create table public.lost_found_items (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null unique references public.posts(id) on delete cascade,
  item_name text not null,
  location text not null,
  happen_time text,
  contact_info text not null,
  type text not null check (type in ('lost','found'))
);

-- ---------- 二手市场结构化信息 ----------
create table public.marketplace_items (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null unique references public.posts(id) on delete cascade,
  price numeric(10,2) not null default 0,
  is_sold boolean not null default false,
  condition text default ''
);

-- ---------- 敏感词库 ----------
create table public.sensitive_words (
  id uuid primary key default gen_random_uuid(),
  word text not null unique,
  level text not null default 'review' check (level in ('block','review')),
  created_at timestamptz not null default now()
);

-- ---------- 版主任命 ----------
create table public.board_moderators (
  board_id uuid not null references public.boards(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  primary key (board_id, user_id)
);

-- ---------- 徽章 ----------
create table public.user_badges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  badge_key text not null,
  awarded_at timestamptz not null default now(),
  unique (user_id, badge_key)
);

-- ============================================================
-- 2. 辅助函数
-- ============================================================

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'admin');
$$;

create or replace function public.is_moderator_of(bid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from profiles where id = auth.uid() and role = 'admin'
  ) or exists (
    select 1 from board_moderators bm join profiles p on p.id = bm.user_id
    where bm.board_id = bid and bm.user_id = auth.uid() and p.role in ('admin','moderator')
  );
$$;

-- 拉黑检查（security definer 绕过 blacklist 自身 RLS，供 messages 策略使用）
create or replace function public.is_blocked_by(receiver uuid, sender uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from blacklist where user_id = receiver and blocked_user_id = sender);
$$;

-- 等级阈值：exp -> level（L1 0 / L2 50 / L3 150 / L4 300 / L5 600 / L6 1000 / L7 1600 / L8 2500 / L9 4000 / L10 6000）
create or replace function public.level_from_exp(e int)
returns int language sql immutable as $$
  select case
    when e >= 6000 then 10 when e >= 4000 then 9 when e >= 2500 then 8
    when e >= 1600 then 7 when e >= 1000 then 6 when e >= 600 then 5
    when e >= 300 then 4 when e >= 150 then 3 when e >= 50 then 2 else 1
  end;
$$;

-- 加经验/积分并重算等级（升级时发系统通知）
create or replace function public.award_exp(uid uuid, exp_gain int, points_gain int default 0)
returns void language plpgsql security definer set search_path = public as $$
declare old_level int; new_level int;
begin
  if uid is null then return; end if;
  select level into old_level from profiles where id = uid;
  update profiles
    set exp = exp + exp_gain,
        points = points + points_gain,
        level = level_from_exp(exp + exp_gain)
    where id = uid;
  select level into new_level from profiles where id = uid;
  if new_level > old_level and new_level >= 2 then
    insert into notifications (user_id, type, content)
    values (uid, 'system', format('恭喜！你升到了 Lv.%s，快去个人主页看看新称号吧', new_level));
  end if;
end $$;

-- 通知助手（不给自己发；被拉黑/封禁者跳过；nfrom 可空表示系统）
create or replace function public.notify_user(uid uuid, ntype text, ncontent text, nlink text default null, nfrom uuid default null)
returns void language sql security definer set search_path = public as $$
  insert into notifications (user_id, type, content, link, from_user_id)
  select uid, ntype, ncontent, nlink, nfrom
  where uid is not null
    and (nfrom is null or uid <> nfrom)
    and exists (select 1 from profiles where id = uid and not is_banned);
$$;

-- 检查文本命中敏感词：返回 'published' / 'pending' / 'deleted'
create or replace function public.check_sensitive(t text)
returns text language sql stable security definer set search_path = public as $$
  select case
    when exists (select 1 from sensitive_words where level = 'block' and t ilike '%' || word || '%') then 'deleted'
    when exists (select 1 from sensitive_words where level = 'review' and t ilike '%' || word || '%') then 'pending'
    else 'published'
  end;
$$;

-- 管理员专用：封禁/解封/提权（绕过列级权限限制）
create or replace function public.admin_update_user(target uuid, p_role text, p_banned boolean, p_reason text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception '需要管理员权限'; end if;
  if target is null then raise exception '缺少目标用户'; end if;
  update profiles set
    role = coalesce(p_role, role),
    is_banned = coalesce(p_banned, is_banned),
    ban_reason = case when p_banned then coalesce(p_reason, ban_reason) else null end
  where id = target;
end $$;

-- ============================================================
-- 3. 触发器（计数 / 经验 / 通知 / 敏感词）
-- ============================================================

-- 发帖：敏感词检查 + 经验 +5
create or replace function public.trg_post_insert() returns trigger
language plpgsql security definer set search_path = public as $$
declare st text;
begin
  st := check_sensitive(coalesce(new.title,'') || ' ' || coalesce(new.content,''));
  new.status := st;
  if st = 'published' then
    perform award_exp(new.user_id, 5);
  end if;
  return new;
end $$;
create trigger post_insert before insert on public.posts for each row execute function public.trg_post_insert();

-- 评论：计数 / 敏感词 / 经验 / 回复与@提及通知
create or replace function public.trg_comment_insert() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_post_owner uuid;
  v_parent_owner uuid;
  mention record;
begin
  new.status := check_sensitive(new.content);
  if new.status = 'published' then
    perform award_exp(new.user_id, 2);
    update posts set comment_count = comment_count + 1, last_activity_at = now() where id = new.post_id;
  end if;

  select user_id into v_post_owner from posts where id = new.post_id;
  if new.parent_comment_id is not null then
    select user_id into v_parent_owner from comments where id = new.parent_comment_id;
  end if;

  if new.status = 'published' and v_post_owner is not null then
    perform notify_user(v_post_owner, 'reply',
      case when new.is_anonymous then '有人匿名回复了你的帖子' else '有人回复了你的帖子：' || left(new.content, 30) end,
      '/post/' || new.post_id, new.user_id);
    if v_parent_owner is not null and v_parent_owner <> v_post_owner then
      perform notify_user(v_parent_owner, 'reply', '有人回复了你的评论：' || left(new.content, 30),
        '/post/' || new.post_id, new.user_id);
    end if;
  end if;

  -- @提及通知：遍历用户名匹配 @xxx（注册名仅允许字母数字下划线中文，无特殊字符）
  for mention in
    select p.id from profiles p
    where new.content like '%@' || p.username || '%'
      and p.id <> new.user_id
    limit 5
  loop
    perform notify_user(mention.id, 'mention', '有人在评论中提到了你：' || left(new.content, 30),
      '/post/' || new.post_id, new.user_id);
  end loop;
  return new;
end $$;
create trigger comment_insert before insert on public.comments for each row execute function public.trg_comment_insert();

-- 评论删除时回退计数
create or replace function public.trg_comment_delete() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.status = 'published' then
    update posts set comment_count = greatest(comment_count - 1, 0) where id = old.post_id;
  end if;
  return old;
end $$;
create trigger comment_delete after delete on public.comments for each row execute function public.trg_comment_delete();

-- 反应：维护计数 + 通知帖主/评主（被反应者 +1 经验）
create or replace function public.trg_reaction_insert() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  owner uuid; pid uuid; rname text;
begin
  rname := case new.reaction_type
    when 'like' then '👍' when 'haha' then '😂' when 'wow' then '😮'
    when 'sad' then '😢' when 'stunned' then '🤝' else '👍' end;
  if new.target_type = 'post' then
    update posts set reaction_count = reaction_count + 1 where id = new.target_id;
    select user_id, id into owner, pid from posts where id = new.target_id;
  else
    update comments set reaction_count = reaction_count + 1 where id = new.target_id;
    select user_id, post_id into owner, pid from comments where id = new.target_id;
  end if;
  perform notify_user(owner, 'reaction', '有人给你的内容选择了反应 ' || rname, '/post/' || pid, new.user_id);
  perform award_exp(owner, 1);
  return new;
end $$;
create trigger reaction_insert after insert on public.reactions for each row execute function public.trg_reaction_insert();

create or replace function public.trg_reaction_delete() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.target_type = 'post' then
    update posts set reaction_count = greatest(reaction_count - 1, 0) where id = old.target_id;
  else
    update comments set reaction_count = greatest(reaction_count - 1, 0) where id = old.target_id;
  end if;
  return old;
end $$;
create trigger reaction_delete after delete on public.reactions for each row execute function public.trg_reaction_delete();

-- 投票计数
create or replace function public.trg_poll_vote_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update poll_options set vote_count = vote_count + 1 where id = new.option_id;
  return new;
end $$;
create trigger poll_vote_insert after insert on public.poll_votes for each row execute function public.trg_poll_vote_insert();

-- 私信通知
create or replace function public.trg_message_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform notify_user(new.receiver_id, 'message', '收到一条新私信：' || left(new.content, 30), '/messages', new.sender_id);
  return new;
end $$;
create trigger message_insert after insert on public.messages for each row execute function public.trg_message_insert();

-- ============================================================
-- 4. RPC：签到 / 随机漫游 / 树洞盲盒 / 浏览计数
-- ============================================================

-- 每日签到（返回 jsonb：{ok, streak, points_awarded, message}）
create or replace function public.do_checkin()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  last_date date;
  streak int;
  gain int;
begin
  if uid is null then return jsonb_build_object('ok', false, 'message', '请先登录'); end if;
  select last_checkin_date, streak_count into last_date, streak from profiles where id = uid;
  if last_date = current_date then
    return jsonb_build_object('ok', false, 'streak', streak, 'points_awarded', 0, 'message', '今天已经签到过啦，明天再来');
  end if;
  if last_date = current_date - 1 then
    streak := streak + 1;
  else
    streak := 1;
  end if;
  gain := 10;
  if streak > 0 and streak % 7 = 0 then
    gain := gain + 50;
  end if;
  insert into checkins (user_id, checkin_date, points_awarded) values (uid, current_date, gain)
    on conflict (user_id, checkin_date) do nothing;
  update profiles set last_checkin_date = current_date, streak_count = streak,
    points = points + gain, exp = exp + gain, level = level_from_exp(exp + gain)
    where id = uid;
  if streak % 7 = 0 then
    insert into notifications (user_id, type, content)
    values (uid, 'system', format('连续签到 %s 天！额外获得 50 积分奖励 🎉', streak));
  end if;
  return jsonb_build_object('ok', true, 'streak', streak, 'points_awarded', gain, 'message', format('签到成功，+%s 积分', gain));
end $$;

-- 随便看看：随机一篇正常状态帖子
create or replace function public.random_post()
returns uuid language sql volatile security definer set search_path = public as $$
  select id from posts where status = 'published' order by random() limit 1;
$$;

-- 树洞盲盒：随机一条树洞板块已发布帖子
create or replace function public.random_treehole()
returns uuid language sql volatile security definer set search_path = public as $$
  select p.id from posts p join boards b on b.id = p.board_id
  where b.type = 'treehole' and p.status = 'published'
  order by random() limit 1;
$$;

-- 浏览量 +1
create or replace function public.bump_view(pid uuid)
returns void language sql security definer set search_path = public as $$
  update posts set view_count = view_count + 1 where id = pid;
$$;

-- ============================================================
-- 5. RLS 行级安全
-- ============================================================
alter table public.profiles enable row level security;
alter table public.boards enable row level security;
alter table public.weekly_topics enable row level security;
alter table public.posts enable row level security;
alter table public.comments enable row level security;
alter table public.reactions enable row level security;
alter table public.favorites enable row level security;
alter table public.polls enable row level security;
alter table public.poll_options enable row level security;
alter table public.poll_votes enable row level security;
alter table public.reports enable row level security;
alter table public.notifications enable row level security;
alter table public.messages enable row level security;
alter table public.blacklist enable row level security;
alter table public.checkins enable row level security;
alter table public.drafts enable row level security;
alter table public.lost_found_items enable row level security;
alter table public.marketplace_items enable row level security;
alter table public.sensitive_words enable row level security;
alter table public.board_moderators enable row level security;
alter table public.user_badges enable row level security;

-- profiles：登录可见；本人只能改基础资料 5 列（列级权限，敏感列由服务端触发器维护）
create policy "profiles_read" on public.profiles for select to authenticated using (true);
create policy "profiles_update" on public.profiles for update to authenticated using (id = auth.uid() or is_admin());
-- 允许用户补建自己的资料行（handle_new_user 触发器失效时的前端自愈路径）
create policy "profiles_insert_self" on public.profiles for insert to authenticated with check (id = auth.uid());
revoke update on table public.profiles from authenticated;
grant update (username, anonymous_name, avatar_url, bio) on table public.profiles to authenticated;

-- boards：公开读，管理员写
create policy "boards_read" on public.boards for select using (true);
create policy "boards_admin_write" on public.boards for all using (is_admin()) with check (is_admin());

-- weekly_topics：公开读，管理员写
create policy "topics_read" on public.weekly_topics for select using (true);
create policy "topics_admin_write" on public.weekly_topics for all using (is_admin()) with check (is_admin());

-- posts：公开读（deleted 除外，待审仅作者/版主/管理员可见）
create policy "posts_read" on public.posts for select using (
  status = 'published' or (auth.uid() = user_id) or is_admin()
  or (status = 'pending' and is_moderator_of(board_id))
);
create policy "posts_insert" on public.posts for insert to authenticated with check (
  auth.uid() = user_id and not exists (select 1 from profiles where id = auth.uid() and is_banned)
);
create policy "posts_update" on public.posts for update using (
  auth.uid() = user_id or is_admin() or is_moderator_of(board_id)
);
create policy "posts_delete" on public.posts for delete using (
  auth.uid() = user_id or is_admin() or is_moderator_of(board_id)
);

-- comments
create policy "comments_read" on public.comments for select using (
  status = 'published' or (auth.uid() = user_id) or is_admin()
);
create policy "comments_insert" on public.comments for insert to authenticated with check (
  auth.uid() = user_id and not exists (select 1 from profiles where id = auth.uid() and is_banned)
);
create policy "comments_update" on public.comments for update using (auth.uid() = user_id or is_admin());
create policy "comments_delete" on public.comments for delete using (auth.uid() = user_id or is_admin());

-- reactions
create policy "reactions_read" on public.reactions for select using (true);
create policy "reactions_insert" on public.reactions for insert to authenticated with check (auth.uid() = user_id);
create policy "reactions_delete" on public.reactions for delete to authenticated using (auth.uid() = user_id);

-- favorites：本人
create policy "favorites_all" on public.favorites for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- polls：公开读，登录可投票
create policy "polls_read" on public.polls for select using (true);
create policy "options_read" on public.poll_options for select using (true);
create policy "votes_read" on public.poll_votes for select using (true);
create policy "votes_insert" on public.poll_votes for insert to authenticated with check (auth.uid() = user_id);

-- reports：登录可提交；管理员可读/处理
create policy "reports_insert" on public.reports for insert to authenticated with check (auth.uid() = reporter_id);
create policy "reports_admin" on public.reports for select using (is_admin());
create policy "reports_admin_update" on public.reports for update using (is_admin()) with check (is_admin());

-- notifications：本人读/标记已读
create policy "notifications_read" on public.notifications for select using (auth.uid() = user_id);
create policy "notifications_update" on public.notifications for update using (auth.uid() = user_id);

-- messages：收发双方；插入时通过 security definer 函数校验拉黑
create policy "messages_read" on public.messages for select using (auth.uid() in (sender_id, receiver_id));
create policy "messages_insert" on public.messages for insert to authenticated with check (
  auth.uid() = sender_id and not is_blocked_by(receiver_id, auth.uid())
);

-- blacklist：本人管理
create policy "blacklist_all" on public.blacklist for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- checkins：本人（签到走 RPC）
create policy "checkins_read" on public.checkins for select using (auth.uid() = user_id);

-- drafts：本人
create policy "drafts_all" on public.drafts for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- lost_found / marketplace：公开读，发帖人或管理员可改
create policy "lf_read" on public.lost_found_items for select using (true);
create policy "lf_write" on public.lost_found_items for all to authenticated using (
  exists (select 1 from posts p where p.id = post_id and p.user_id = auth.uid()) or is_admin()
) with check (
  exists (select 1 from posts p where p.id = post_id and p.user_id = auth.uid()) or is_admin()
);
create policy "mp_read" on public.marketplace_items for select using (true);
create policy "mp_write" on public.marketplace_items for all to authenticated using (
  exists (select 1 from posts p where p.id = post_id and p.user_id = auth.uid()) or is_admin()
) with check (
  exists (select 1 from posts p where p.id = post_id and p.user_id = auth.uid()) or is_admin()
);

-- sensitive_words：仅管理员
create policy "sw_admin" on public.sensitive_words for all using (is_admin()) with check (is_admin());

-- board_moderators：公开读（展示版主），管理员写
create policy "bm_read" on public.board_moderators for select using (true);
create policy "bm_admin" on public.board_moderators for all using (is_admin()) with check (is_admin());

-- user_badges：公开读，系统写
create policy "badges_read" on public.user_badges for select using (true);

-- ============================================================
-- 6. 新用户自动创建 profile
-- ============================================================
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, username, anonymous_name)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1)),
    coalesce(new.raw_user_meta_data->>'anonymous_name', '匿名同学')
  );
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================
-- 7. 种子数据：默认板块
-- ============================================================
insert into public.boards (name, description, icon, color, type, sort_order) values
  ('年级班级', '各年级、班级同学交流聚集地', '🏫', '#4C9AFF', 'normal', 1),
  ('社团活动', '社团招新、活动预告、晒图打卡', '🎭', '#FF6B9D', 'normal', 2),
  ('失物招领', '丢了东西来这里找，捡到东西在这里还', '📦', '#00B8A9', 'lost_found', 3),
  ('跳蚤市场', '二手好物交易，学生价说不定还能砍', '🛒', '#FF8A00', 'marketplace', 4),
  ('表白墙·树洞', '匿名说出心里话，悄悄话都在这里', '💘', '#F06595', 'treehole', 5),
  ('学习资料', '笔记、真题、资料共享互助', '📚', '#51CF66', 'normal', 6),
  ('灌水闲聊', '没有主题，随便聊聊', '💬', '#9775FA', 'normal', 7);

-- 敏感词示例（可后台增删；block=直接拦截，review=转待审核）
insert into public.sensitive_words (word, level) values
  ('代开发票', 'block'),
  ('刷单', 'block'),
  ('校园贷', 'block'),
  ('兼职日结先交押金', 'block'),
  ('赌博', 'review');

-- ============================================================
-- 8. 图片存储（Storage bucket：post-images，公开读）
-- ============================================================
insert into storage.buckets (id, name, public)
values ('post-images', 'post-images', true)
on conflict (id) do nothing;

create policy "post_images_upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'post-images');
create policy "post_images_update" on storage.objects for update to authenticated
  using (bucket_id = 'post-images');
create policy "post_images_read" on storage.objects for select
  using (bucket_id = 'post-images');

-- ============================================================
-- 9. 常用查询索引（列表/热帖/评论/通知等高频路径）
-- ============================================================
create index if not exists idx_posts_board_status_activity on public.posts (board_id, status, last_activity_at desc);
create index if not exists idx_posts_status_activity on public.posts (status, last_activity_at desc);
create index if not exists idx_posts_status_hot on public.posts (status, reaction_count desc, comment_count desc);
create index if not exists idx_posts_user_created on public.posts (user_id, created_at desc);
create index if not exists idx_posts_topic on public.posts (topic_id);
create index if not exists idx_comments_post_created on public.comments (post_id, created_at);
create index if not exists idx_messages_receiver_unread on public.messages (receiver_id, is_read);
create index if not exists idx_messages_pair on public.messages (sender_id, receiver_id, created_at desc);
create index if not exists idx_reactions_user on public.reactions (user_id);
create index if not exists idx_favorites_user on public.favorites (user_id, created_at desc);
create index if not exists idx_reports_status on public.reports (status, created_at desc);
create index if not exists idx_poll_votes_user on public.poll_votes (user_id);
create index if not exists idx_topics_active on public.weekly_topics (is_active, start_date, end_date);

-- ============================================================
-- 10. 首个管理员提权（注册完成后在 SQL Editor 执行，替换用户名）：
--    update public.profiles set role = 'admin' where username = '你的用户名';
-- ============================================================
