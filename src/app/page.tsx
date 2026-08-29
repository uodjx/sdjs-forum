"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { keepPreviousData, useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { AlertCircle, Bot, Crown, Dices, Flame, Gift, Hash, Landmark, PenLine } from "lucide-react";
import type { Board, Post, WeeklyTopic } from "@/lib/types";
import { fetchPosts, fetchHotPosts, fetchBlockedIds } from "@/lib/queries";
import { supabase, supabaseConfigured, translateDbError } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { Empty, NotConfigured, Avatar, Tag, SegmentedTabs, LoadMoreButton, PostCardSkeleton, ErrorState } from "@/components/ui";
import { PostCard } from "@/components/post-card";
import { CheckinCard } from "@/components/checkin-card";
import { toast } from "sonner";
import { truncate } from "@/lib/utils";
import { cn } from "@/lib/utils";

function today0(): string {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

export default function HomePage() {
  if (!supabaseConfigured) {
    return (
      <div className="py-10">
        <div className="mb-8 text-center">
          <h1 className="text-2xl font-semibold tracking-tight">山东技师学院学生论坛</h1>
          <p className="mt-2 text-sm text-text2">山技学生的网上聚集地</p>
        </div>
        <NotConfigured />
      </div>
    );
  }
  return <HomeBody />;
}

function HomeBody() {
  const router = useRouter();
  const { user } = useSession();
  const [sort, setSort] = useState<"latest" | "hot">("latest");
  const [roaming, setRoaming] = useState(false);

  const { data: boards } = useQuery({
    queryKey: ["boards"],
    queryFn: async () => {
      const { data } = await supabase().from("boards").select("*").order("sort_order");
      return (data as Board[]) ?? [];
    },
  });

  const { data: topic } = useQuery({
    queryKey: ["activeTopic"],
    queryFn: async () => {
      const now = new Date().toISOString().slice(0, 10);
      const { data } = await supabase()
        .from("weekly_topics")
        .select("*")
        .eq("is_active", true)
        .lte("start_date", now)
        .gte("end_date", now)
        .maybeSingle();
      return (data as WeeklyTopic) ?? null;
    },
  });

  const { data: blocked } = useQuery({
    queryKey: ["blocked", user?.id],
    queryFn: () => fetchBlockedIds(user!.id),
    enabled: Boolean(user),
  });

  const postsQuery = useInfiniteQuery({
    queryKey: ["posts", sort, user?.id ?? "anon"],
    queryFn: ({ pageParam }) => fetchPosts({ sort, page: pageParam }),
    initialPageParam: 0,
    getNextPageParam: (last, all) => (last.hasMore ? all.length : undefined),
    // 切换 最新/最热 时保留上一组数据即时渲染，后台刷新新排序
    placeholderData: keepPreviousData,
    retry: 1,
    select: (data) => {
      const rows = data.pages.flatMap((p) => p.posts);
      const b = blocked ?? [];
      return b.length > 0 ? rows.filter((r) => !r.user_id || !b.includes(r.user_id)) : rows;
    },
  });

  const { data: hot } = useQuery({
    queryKey: ["hotToday"],
    queryFn: () => fetchHotPosts(today0()),
  });

  const posts = postsQuery.data ?? [];

  const randomRoam = async () => {
    if (roaming) return;
    setRoaming(true);
    try {
      const { data } = await supabase().rpc("random_post");
      if (data) router.push(`/post/${data}`);
      else toast("还没有帖子，快去发第一帖！");
    } catch {
      toast.error("漫游失败，再试一次");
    } finally {
      setRoaming(false);
    }
  };

  const treeholeBox = async () => {
    try {
      const { data } = await supabase().rpc("random_treehole");
      if (data) router.push(`/post/${data}`);
      else toast("树洞里还没有悄悄话");
    } catch {
      toast.error("开盒失败，再试一次");
    }
  };

  const star = hot?.[0];

  const sidebar = (
    <aside className="hidden md:block">
      <div className="card sticky top-[72px] overflow-hidden p-1.5">
        <SideLink href="/" icon={<Landmark size={15} />} label="综合广场" />
        <p className="px-3 pb-1 pt-3 text-[11px] font-medium text-text2">板块</p>
        {(boards ?? []).map((b) => (
          <SideLink
            key={b.id}
            href={`/board/${b.id}`}
            label={b.name}
            dot={<span className="h-2 w-2 shrink-0 rounded-full" style={{ background: b.color }} />}
          />
        ))}
        <div className="my-1.5 border-t border-bd" />
        <button
          onClick={randomRoam}
          disabled={roaming}
          className="flex w-full items-center gap-2.5 rounded-md px-3 py-1.5 text-left text-[13px] text-text2 transition-colors hover:bg-surface2 hover:text-text"
        >
          <Dices size={15} /> {roaming ? "漫游中…" : "随便看看"}
        </button>
        <button
          onClick={treeholeBox}
          className="flex w-full items-center gap-2.5 rounded-md px-3 py-1.5 text-left text-[13px] text-text2 transition-colors hover:bg-surface2 hover:text-text"
        >
          <Gift size={15} /> 树洞盲盒
        </button>
      </div>
    </aside>
  );

  return (
    <div className="grid gap-5 md:grid-cols-[210px_minmax(0,1fr)] lg:grid-cols-[210px_minmax(0,1fr)_290px]">
      {sidebar}

      <section className="min-w-0 space-y-4">
        {topic && (
          <Link href={`/topic/${topic.id}`} className="card card-hover block bg-brandsoft p-4">
            <div className="flex items-center gap-2">
              <Tag color="var(--brand)">
                <Hash size={11} /> 本周话题
              </Tag>
              <span className="tnum text-xs text-text2">
                {topic.start_date.slice(5)} ~ {topic.end_date.slice(5)}
              </span>
            </div>
            <h2 className="mt-1.5 text-[15px] font-semibold">{topic.title}</h2>
            {topic.description && <p className="mt-0.5 text-[13px] text-text2">{topic.description}</p>}
          </Link>
        )}

        <div className="flex items-center justify-between">
          <SegmentedTabs
            value={sort}
            onChange={setSort}
            options={[
              { key: "latest", label: "最新" },
              { key: "hot", label: "最热" },
            ]}
          />
          <Link href="/new" className="btn btn-primary btn-sm">
            <PenLine size={14} />
            发帖
          </Link>
        </div>

        {postsQuery.isError ? (
          <ErrorState
            message={translateDbError(postsQuery.error)}
            onRetry={() => postsQuery.refetch()}
          />
        ) : postsQuery.isLoading ? (
          <div className="space-y-3">
            {[0, 1, 2, 3].map((i) => (
              <PostCardSkeleton key={i} />
            ))}
          </div>
        ) : posts.length === 0 ? (
          <Empty icon={<Bot size={20} strokeWidth={1.75} />} text="还没有帖子" hint="第一帖由你来发！点击右上角「发帖」开始">
            <Link href="/new" className="btn btn-primary btn-sm">
              发布第一帖
            </Link>
          </Empty>
        ) : (
          <div className="space-y-3">
            {posts.map((p: Post) => (
              <PostCard key={p.id} post={p} />
            ))}
            {postsQuery.hasNextPage && (
              <LoadMoreButton onClick={() => postsQuery.fetchNextPage()} loading={postsQuery.isFetchingNextPage} />
            )}
          </div>
        )}

        <div className="grid grid-cols-2 gap-3 md:hidden">
          <button onClick={randomRoam} className="btn btn-secondary py-2.5">
            <Dices size={15} /> 随便看看
          </button>
          <button onClick={treeholeBox} className="btn btn-secondary py-2.5">
            <Gift size={15} /> 树洞盲盒
          </button>
        </div>
      </section>

      <aside className="hidden lg:block space-y-4">
        <CheckinCard />

        {star && (
          <div className="card p-4">
            <p className="mb-2.5 flex items-center gap-1.5 text-sm font-semibold">
              <Crown size={15} className="text-amber" /> 今日之星
            </p>
            {star.is_anonymous ? (
              <p className="text-[13px] text-text2">今日之星是一位匿名同学</p>
            ) : (
              <div className="flex items-center gap-3">
                <Avatar name={star.profiles?.username ?? "?"} url={star.profiles?.avatar_url} size={40} />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{star.profiles?.username}</p>
                  <p className="truncate text-xs text-text2">
                    凭《{truncate(star.title, 12)}》收获 {star.reaction_count} 反应
                  </p>
                </div>
              </div>
            )}
          </div>
        )}

        <div className="card p-4">
          <div className="mb-2.5 flex items-center justify-between">
            <p className="flex items-center gap-1.5 text-sm font-semibold">
              <Flame size={15} className="text-amber" /> 今日热帖
            </p>
            <span className="text-[11px] text-text2">按反应数</span>
          </div>
          {!hot || hot.length === 0 ? (
            <p className="text-xs text-text2">今天还没有热帖，快来抢沙发</p>
          ) : (
            <ol className="space-y-2.5">
              {hot.map((p, i) => (
                <li key={p.id} className="flex items-baseline gap-2 text-[13px]">
                  <span
                    className={cn(
                      "tnum w-4 shrink-0 text-center font-semibold",
                      i === 0 ? "text-red" : i === 1 ? "text-amber" : "text-text2"
                    )}
                  >
                    {i + 1}
                  </span>
                  <Link href={`/post/${p.id}`} className="min-w-0 flex-1 truncate transition-colors hover:text-brand">
                    {p.title}
                  </Link>
                  <span className="tnum shrink-0 text-[11px] text-text2">{p.reaction_count}</span>
                </li>
              ))}
            </ol>
          )}
        </div>
      </aside>
    </div>
  );
}

function SideLink({
  href,
  icon,
  label,
  dot,
}: {
  href: string;
  icon?: React.ReactNode;
  label: string;
  dot?: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className="flex items-center gap-2.5 rounded-md px-3 py-1.5 text-[13px] font-medium text-text2 transition-colors hover:bg-surface2 hover:text-text"
    >
      {icon ?? dot}
      {label}
    </Link>
  );
}

// 加载失败状态：明确报错 + 重试，不静默
// （实现在 components/ui.tsx 的 ErrorState，此处不重复定义）
