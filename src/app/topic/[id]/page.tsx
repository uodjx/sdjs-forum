"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Flame, Hash, Mic } from "lucide-react";
import type { WeeklyTopic, Post } from "@/lib/types";
import { fetchPosts, fetchBlockedIds } from "@/lib/queries";
import { supabase, supabaseConfigured } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { Empty, NotConfigured, Tag, PostCardSkeleton, Spinner } from "@/components/ui";
import { PostCard } from "@/components/post-card";
import { formatDate } from "@/lib/utils";

export default function TopicPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useSession();

  const { data: topic, isLoading } = useQuery({
    queryKey: ["topic", id],
    queryFn: async () => {
      const { data } = await supabase().from("weekly_topics").select("*").eq("id", id).maybeSingle();
      return (data as WeeklyTopic) ?? null;
    },
    enabled: supabaseConfigured,
  });

  const { data: blocked } = useQuery({
    queryKey: ["blocked", user?.id],
    queryFn: () => fetchBlockedIds(user!.id),
    enabled: Boolean(user),
  });

  const { data: posts, isLoading: postsLoading } = useQuery({
    queryKey: ["topicPosts", id, user?.id ?? "anon"],
    queryFn: () => fetchPosts({ topicId: id, sort: "latest" }),
    enabled: supabaseConfigured && Boolean(topic),
    select: (data) => {
      const b = blocked ?? [];
      return b.length > 0 ? data.posts.filter((r) => !r.user_id || !b.includes(r.user_id)) : data.posts;
    },
  });

  if (!supabaseConfigured) return <NotConfigured feature="话题挑战" />;
  if (isLoading) return <Spinner />;
  if (!topic)
    return (
      <div className="mx-auto max-w-lg py-10">
        <Empty text="话题不存在" />
      </div>
    );

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <header className="card bg-brandsoft p-5">
        <Tag color="var(--brand)">
          <Flame size={11} /> 本周话题挑战
        </Tag>
        <h1 className="mt-2 text-xl font-semibold tracking-tight">{topic.title}</h1>
        {topic.description && <p className="mt-1.5 text-[13px] text-text2">{topic.description}</p>}
        <p className="tnum mt-2 text-xs text-text2">
          活动时间：{formatDate(topic.start_date)} ~ {formatDate(topic.end_date)}
        </p>
        <Link href={`/new?topic=${topic.id}`} className="btn btn-primary btn-sm mt-3">
          <Hash size={13} /> 参与话题
        </Link>
      </header>

      <h2 className="text-sm font-semibold">同学们的分享{posts ? `（${posts.length}）` : ""}</h2>
      {postsLoading ? (
        <div className="space-y-3">
          {[0, 1].map((i) => (
            <PostCardSkeleton key={i} />
          ))}
        </div>
      ) : (posts ?? []).length === 0 ? (
        <Empty icon={<Mic size={20} strokeWidth={1.75} />} text="还没有人参与这个话题" hint="第一个分享的人最酷" />
      ) : (
        <div className="space-y-3">
          {posts!.map((p: Post) => (
            <PostCard key={p.id} post={p} />
          ))}
        </div>
      )}
    </div>
  );
}
