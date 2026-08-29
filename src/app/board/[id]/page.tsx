"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { PenLine, Users } from "lucide-react";
import type { Board, Post, LostFoundItem, MarketplaceItem } from "@/lib/types";
import { fetchPosts, fetchBlockedIds } from "@/lib/queries";
import { supabase, supabaseConfigured, translateDbError } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { Empty, NotConfigured, Tag, LoadMoreButton, PostCardSkeleton, ErrorState } from "@/components/ui";
import { PostCard } from "@/components/post-card";

export default function BoardPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useSession();

  const { data: board } = useQuery({
    queryKey: ["board", id],
    queryFn: async () => {
      const { data } = await supabase().from("boards").select("*").eq("id", id).maybeSingle();
      return (data as Board) ?? null;
    },
    enabled: supabaseConfigured,
  });

  const { data: blocked } = useQuery({
    queryKey: ["blocked", user?.id],
    queryFn: () => fetchBlockedIds(user!.id),
    enabled: Boolean(user),
  });

  const listQuery = useInfiniteQuery({
    queryKey: ["boardPosts", id, user?.id ?? "anon"],
    initialPageParam: 0,
    queryFn: ({ pageParam }) => fetchPosts({ boardId: id, sort: "latest", page: pageParam }),
    getNextPageParam: (last, all) => (last.hasMore ? all.length : undefined),
    retry: 1,
    select: (data) => {
      const rows = data.pages.flatMap((p) => p.posts);
      const b = blocked ?? [];
      return b.length > 0 ? rows.filter((r) => !r.user_id || !b.includes(r.user_id)) : rows;
    },
    enabled: supabaseConfigured,
  });

  // 结构化信息批量加载（失物招领 / 二手）
  const postIds = (listQuery.data ?? []).map((p) => p.id).join(",");
  const { data: lfItems } = useQuery({
    queryKey: ["boardLf", postIds],
    queryFn: async () => {
      const ids = postIds.split(",").filter(Boolean);
      if (ids.length === 0) return {};
      const { data } = await supabase().from("lost_found_items").select("*").in("post_id", ids);
      return Object.fromEntries(((data ?? []) as LostFoundItem[]).map((it) => [it.post_id, it]));
    },
    enabled: postIds.length > 0,
  });
  const { data: mpItems } = useQuery({
    queryKey: ["boardMp", postIds],
    queryFn: async () => {
      const ids = postIds.split(",").filter(Boolean);
      if (ids.length === 0) return {};
      const { data } = await supabase().from("marketplace_items").select("*").in("post_id", ids);
      return Object.fromEntries(((data ?? []) as MarketplaceItem[]).map((it) => [it.post_id, it]));
    },
    enabled: postIds.length > 0,
  });

  if (!supabaseConfigured) return <NotConfigured feature="板块" />;

  if (!board && !listQuery.isLoading)
    return (
      <div className="mx-auto max-w-lg py-10">
        <Empty text="板块不存在" />
      </div>
    );
  if (!board) return <PostCardSkeleton />;

  const posts = listQuery.data ?? [];

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <header className="card p-5">
        <div className="flex items-start gap-3.5">
          <span
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-xl"
            style={{ background: `color-mix(in srgb, ${board.color} 14%, transparent)` }}
          >
            {board.icon}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-semibold tracking-tight">{board.name}</h1>
              {board.type !== "normal" && (
                <Tag color={board.color}>
                  {board.type === "treehole" ? "匿名区" : board.type === "lost_found" ? "结构化发帖" : "二手交易"}
                </Tag>
              )}
            </div>
            <p className="mt-0.5 text-[13px] text-text2">{board.description}</p>
          </div>
          <Link href={`/new?board=${board.id}`} className="btn btn-primary btn-sm shrink-0">
            <PenLine size={14} /> 发帖
          </Link>
        </div>
      </header>

      {listQuery.isError ? (
        <ErrorState message={translateDbError(listQuery.error)} onRetry={() => listQuery.refetch()} />
      ) : listQuery.isLoading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <PostCardSkeleton key={i} />
          ))}
        </div>
      ) : posts.length === 0 ? (
        <Empty icon={<Users size={20} strokeWidth={1.75} />} text="这个板块还没有帖子" hint="成为第一个发言的人">
          <Link href={`/new?board=${board.id}`} className="btn btn-primary btn-sm">
            去发帖
          </Link>
        </Empty>
      ) : (
        <div className="space-y-3">
          {posts.map((p: Post) => (
            <PostCard
              key={p.id}
              post={p}
              lostFound={lfItems?.[p.id] ?? null}
              marketplace={mpItems?.[p.id] ?? null}
            />
          ))}
          {listQuery.hasNextPage && (
            <LoadMoreButton onClick={() => listQuery.fetchNextPage()} loading={listQuery.isFetchingNextPage} />
          )}
        </div>
      )}
    </div>
  );
}
