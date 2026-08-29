"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Search, TextSearch } from "lucide-react";
import type { Post } from "@/lib/types";
import { fetchPosts, fetchBlockedIds } from "@/lib/queries";
import { supabaseConfigured, translateDbError } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { Empty, NotConfigured, PostCardSkeleton, ErrorState } from "@/components/ui";
import { PostCard } from "@/components/post-card";

export default function SearchPage() {
  if (!supabaseConfigured) return <NotConfigured feature="搜索" />;
  return (
    <Suspense fallback={<PostCardSkeleton />}>
      <SearchInner />
    </Suspense>
  );
}

function SearchInner() {
  const params = useSearchParams();
  const q = params.get("q") ?? "";
  const { user } = useSession();

  const { data: blocked } = useQuery({
    queryKey: ["blocked", user?.id],
    queryFn: () => fetchBlockedIds(user!.id),
    enabled: Boolean(user),
  });

  const { data: posts, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["search", q, user?.id ?? "anon"],
    queryFn: () => fetchPosts({ search: q.trim(), sort: "latest" }),
    enabled: Boolean(q.trim()),
    retry: 1,
    select: (data) => {
      const b = blocked ?? [];
      const rows = data.posts;
      return b.length > 0 ? rows.filter((r) => !r.user_id || !b.includes(r.user_id)) : rows;
    },
  });

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="flex items-center gap-2 text-lg font-semibold tracking-tight">
        <Search size={18} className="text-brand" />
        搜索：{q || "（空）"}
      </h1>

      {!q.trim() ? (
        <Empty icon={<TextSearch size={20} strokeWidth={1.75} />} text="输入关键词搜帖子" hint="标题和正文都会搜索" />
      ) : isError ? (
        <ErrorState message={translateDbError(error)} onRetry={() => refetch()} />
      ) : isLoading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <PostCardSkeleton key={i} />
          ))}
        </div>
      ) : (posts ?? []).length === 0 ? (
        <Empty icon={<TextSearch size={20} strokeWidth={1.75} />} text={`没有找到和「${q}」相关的帖子`} hint="换个关键词试试，或者发一帖问问大家" />
      ) : (
        <>
          <p className="tnum text-[13px] text-text2">找到 {posts!.length} 条结果</p>
          <div className="space-y-3">
            {posts!.map((p: Post) => (
              <PostCard key={p.id} post={p} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
