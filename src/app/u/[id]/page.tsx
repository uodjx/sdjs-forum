"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Award, Ban, CalendarDays, Mail, ShieldOff } from "lucide-react";
import type { Post, Profile } from "@/lib/types";
import { fetchPosts, fetchBlockedIds } from "@/lib/queries";
import { supabase, supabaseConfigured } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { Empty, NotConfigured, Avatar, LevelChip, ExpBar, ConfirmButton, PostCardSkeleton, Spinner } from "@/components/ui";
import { PostCard } from "@/components/post-card";
import { levelTitle, BADGES } from "@/lib/constants";
import { toast } from "sonner";
import { formatDate } from "@/lib/utils";

export default function UserProfilePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { user } = useSession();

  const { data: profile, isLoading } = useQuery({
    queryKey: ["profile", id],
    queryFn: async () => {
      const { data } = await supabase().from("profiles").select("*").eq("id", id).maybeSingle();
      return (data as Profile) ?? null;
    },
    enabled: supabaseConfigured,
  });

  const { data: blocked } = useQuery({
    queryKey: ["blocked", user?.id],
    queryFn: () => fetchBlockedIds(user!.id),
    enabled: Boolean(user),
  });

  const { data: posts, isLoading: postsLoading } = useQuery({
    queryKey: ["userPosts", id, user?.id ?? "anon"],
    queryFn: () => fetchPosts({ authorId: id, status: "published", sort: "latest" }),
    enabled: Boolean(profile),
    select: (data) => {
      const b = blocked ?? [];
      return b.length > 0 ? data.posts.filter((r) => !r.user_id || !b.includes(r.user_id)) : data.posts;
    },
  });

  const { data: badges } = useQuery({
    queryKey: ["badges", id],
    queryFn: async () => {
      const { data } = await supabase().from("user_badges").select("badge_key").eq("user_id", id);
      return ((data ?? []) as { badge_key: string }[]).map((r) => r.badge_key);
    },
    enabled: Boolean(profile),
  });

  if (!supabaseConfigured) return <NotConfigured />;
  if (isLoading) return <Spinner />;
  if (!profile)
    return (
      <div className="mx-auto max-w-lg py-10">
        <Empty text="用户不存在" />
      </div>
    );

  const isMe = user?.id === profile.id;

  const block = async () => {
    if (!user) {
      router.push("/login");
      return;
    }
    const { error } = await supabase().from("blacklist").insert({ user_id: user.id, blocked_user_id: profile.id });
    if (error) {
      toast.error(error.message.includes("duplicate") ? "已经拉黑过了" : "拉黑失败");
      return;
    }
    toast.success("已拉黑");
  };

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <header className="card p-5">
        <div className="flex items-start gap-4">
          <Avatar name={profile.username} url={profile.avatar_url} size={64} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-semibold tracking-tight">{profile.username}</h1>
              <LevelChip level={profile.level} />
              <span className="text-xs font-medium text-text2">{levelTitle(profile.level)}</span>
              {profile.is_banned && (
                <span className="pill border border-red/40 text-red">已封禁</span>
              )}
            </div>
            <p className="mt-1 text-[13px] text-text2">{profile.bio || "这个人很懒，什么都没留下"}</p>
            <p className="tnum mt-1 flex items-center gap-1 text-xs text-text2">
              <CalendarDays size={11} /> 加入于 {formatDate(profile.created_at)} · 已发 {posts?.length ?? 0} 帖
            </p>
          </div>
          {!isMe && user && (
            <div className="flex shrink-0 flex-col gap-2">
              <Link href={`/messages?to=${profile.id}`} className="btn btn-primary btn-sm">
                <Mail size={13} /> 私信
              </Link>
              <ConfirmButton
                onConfirm={block}
                title="拉黑用户"
                message={`拉黑后将看不到 ${profile.username} 的帖子和评论，对方也无法私信你。`}
                className="btn btn-danger btn-sm"
              >
                <Ban size={13} /> 拉黑
              </ConfirmButton>
            </div>
          )}
        </div>
        <div className="mt-4">
          <ExpBar level={profile.level} exp={profile.exp} />
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {BADGES.map((b) => {
            const got = badges?.includes(b.key);
            return (
              <span
                key={b.key}
                title={`${b.name}：${b.desc}`}
                className={
                  got
                    ? "pill border border-amber/40 bg-amber/10 text-amber"
                    : "pill border border-bd bg-surface2 text-text2 opacity-60"
                }
              >
                <Award size={11} /> {b.name}
              </span>
            );
          })}
        </div>
      </header>

      <h2 className="text-sm font-semibold">TA 的帖子{posts ? `（${posts.length}）` : ""}</h2>
      {postsLoading ? (
        <div className="space-y-3">
          {[0, 1].map((i) => (
            <PostCardSkeleton key={i} />
          ))}
        </div>
      ) : (posts ?? []).length === 0 ? (
        <Empty icon={<ShieldOff size={20} strokeWidth={1.75} />} text="还没有公开帖子" />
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
