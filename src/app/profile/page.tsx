"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Award, Bookmark, FileEdit, KeyRound, LogOut, Settings as SettingsIcon, SquarePen, Ban,
} from "lucide-react";
import type { Post, Draft, Profile } from "@/lib/types";
import { fetchPosts, fetchUserTitles } from "@/lib/queries";
import { supabase, supabaseConfigured } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { Empty, NotConfigured, Avatar, LevelChip, ExpBar, ConfirmButton, SegmentedTabs, PostCardSkeleton, TitleTag, Skeleton } from "@/components/ui";
import { AvatarUploader } from "@/components/avatar-uploader";
import { PostCard } from "@/components/post-card";
import { levelTitle } from "@/lib/constants";
import { toast } from "sonner";
import { cn, timeAgo, toEmail } from "@/lib/utils";

type Tab = "posts" | "favorites" | "drafts" | "blacklist" | "settings";

export default function MyProfilePage() {
  const router = useRouter();
  const { user, profile, loading: sessionLoading, refresh } = useSession();
  const [tab, setTab] = useState<Tab>("posts");

  if (!supabaseConfigured) return <NotConfigured />;
  if (sessionLoading) return <PostCardSkeleton />;
  if (!user)
    return (
      <div className="mx-auto max-w-lg py-10">
        <Empty icon={<KeyRound size={20} strokeWidth={1.75} />} text="请先登录">
          <Link href="/login" className="btn btn-primary btn-sm">
            去登录
          </Link>
        </Empty>
      </div>
    );
  if (!profile) return <PostCardSkeleton />;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <header className="card p-5">
        <div className="flex items-center gap-4">
          <Avatar name={profile.username} url={profile.avatar_url} size={64} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-semibold tracking-tight">{profile.username}</h1>
              <LevelChip level={profile.level} />
              <span className="text-xs font-medium text-text2">{levelTitle(profile.level)}</span>
            </div>
            <p className="mt-0.5 text-xs text-text2">
              匿名昵称：{profile.anonymous_name} · <span className="tnum">积分 {profile.points}</span>
            </p>
          </div>
        </div>
        <div className="mt-4">
          <ExpBar level={profile.level} exp={profile.exp} />
        </div>
        <MyTitles userId={user.id} />
      </header>

      <nav className="overflow-x-auto pb-0.5">
        <SegmentedTabs
          value={tab}
          onChange={setTab}
          options={[
            { key: "posts", label: "我的帖子" },
            { key: "favorites", label: "收藏" },
            { key: "drafts", label: "草稿箱" },
            { key: "blacklist", label: "黑名单" },
            { key: "settings", label: "设置" },
          ]}
        />
      </nav>

      {tab === "posts" && <MyPosts userId={user.id} />}
      {tab === "favorites" && <MyFavorites userId={user.id} />}
      {tab === "drafts" && <MyDrafts userId={user.id} />}
      {tab === "blacklist" && <MyBlacklist userId={user.id} onChange={refresh} />}
      {tab === "settings" && <Settings profile={profile} onSaved={refresh} />}
    </div>
  );
}

function MyPosts({ userId }: { userId: string }) {
  const { data: posts, isLoading } = useQuerySafe(["myPosts", userId], async () => {
    const { posts } = await fetchPosts({ authorId: userId, status: "all", sort: "latest" });
    return posts.filter((p) => p.status !== "deleted");
  });

  if (isLoading) return <PostCardSkeleton />;
  if (!posts || posts.length === 0)
    return <Empty icon={<SquarePen size={20} strokeWidth={1.75} />} text="还没发过帖子" hint="去灌水区冒个泡？" />;
  return (
    <div className="space-y-3">
      {posts.map((p: Post) => (
        <PostCard key={p.id} post={p} />
      ))}
    </div>
  );
}

function MyTitles({ userId }: { userId: string }) {
  const { data: titles, isLoading } = useQuerySafe(["myTitlesFull", userId], () => fetchUserTitles(userId));
  if (isLoading) return <Skeleton className="h-6 w-64 rounded-full" />;
  if (!titles || titles.length === 0)
    return (
      <p className="mt-3 flex items-center gap-1.5 text-xs text-text2">
        <Award size={12} /> 暂无称号 —— 管理员可能正在为你准备惊喜
      </p>
    );
  return (
    <div className="mt-3 flex flex-wrap gap-1.5">
      {titles.map((t) => (
        <TitleTag
          key={t.id}
          name={t.titles?.name ?? "称号"}
          color={t.titles?.color ?? "#4F46E5"}
        />
      ))}
    </div>
  );
}

function MyFavorites({ userId }: { userId: string }) {
  const { data: posts, isLoading } = useQuerySafe(["myFavorites", userId], () =>
    fetchPosts({ favoriteOf: userId }).then((r) => r.posts)
  );

  if (isLoading) return <PostCardSkeleton />;
  if (!posts || posts.length === 0)
    return <Empty icon={<Bookmark size={20} strokeWidth={1.75} />} text="还没有收藏" hint="看到好帖子点收藏，以后好找" />;
  return (
    <div className="space-y-3">
      {posts.map((p: Post) => (
        <PostCard key={p.id} post={p} />
      ))}
    </div>
  );
}

// 简单包装：未登录不发请求
import { useQuery } from "@tanstack/react-query";
function useQuerySafe<T>(key: unknown[], fn: () => Promise<T>) {
  const { user } = useSession();
  return useQuery({ queryKey: key, queryFn: fn, enabled: Boolean(user) });
}

function MyDrafts({ userId }: { userId: string }) {
  const { data: drafts, isLoading } = useQuerySafe(["myDrafts", userId], async () => {
    const { data } = await supabase().from("drafts").select("*").eq("user_id", userId);
    return (data as Draft[]) ?? [];
  });
  const { data: boards } = useQuerySafe(["boardNames"], async () => {
    const { data } = await supabase().from("boards").select("id,name,icon");
    const m: Record<string, string> = {};
    for (const b of (data ?? []) as { id: string; name: string; icon: string }[]) m[b.id] = `${b.icon} ${b.name}`;
    return m;
  });

  if (isLoading) return <PostCardSkeleton />;
  if (!drafts || drafts.length === 0)
    return <Empty icon={<FileEdit size={20} strokeWidth={1.75} />} text="没有草稿" hint="写一半的帖子会自动存到这里" />;
  return (
    <div className="space-y-3">
      {drafts.map((d) => (
        <div key={d.id} className="card card-hover flex items-center gap-3 p-4">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{d.title || "（无标题草稿）"}</p>
            <p className="tnum mt-0.5 text-xs text-text2">
              {boards?.[d.board_id ?? ""] ?? "未选板块"} · {timeAgo(d.updated_at)}
              {d.poll_question ? " · 含投票" : ""}
            </p>
            {d.content && <p className="clamp-2 mt-1 text-xs text-text2">{d.content}</p>}
          </div>
          {d.board_id && (
            <Link href={`/new?board=${d.board_id}`} className="btn btn-secondary btn-sm shrink-0">
              继续编辑
            </Link>
          )}
        </div>
      ))}
    </div>
  );
}

function MyBlacklist({ userId, onChange }: { userId: string; onChange: () => void }) {
  const { data: rows, isLoading, refetch } = useQuerySafe(["myBlacklist", userId], async () => {
    const { data: bl } = await supabase()
      .from("blacklist")
      .select("id, blocked_user_id")
      .eq("user_id", userId);
    const raw = (bl ?? []) as { id: string; blocked_user_id: string }[];
    if (raw.length === 0) return [];
    const { data: ps } = await supabase()
      .from("profiles")
      .select("id, username, avatar_url")
      .in("id", raw.map((r) => r.blocked_user_id));
    const pmap = new Map(((ps ?? []) as Profile[]).map((p) => [p.id, p]));
    return raw.map((r) => ({ id: r.id, blocked: pmap.get(r.blocked_user_id)! })).filter((r) => r.blocked);
  });

  const unblock = async (id: string) => {
    await supabase().from("blacklist").delete().eq("id", id);
    await refetch();
    onChange();
  };

  if (isLoading) return <PostCardSkeleton />;
  if (!rows || rows.length === 0)
    return <Empty icon={<Ban size={20} strokeWidth={1.75} />} text="黑名单是空的" hint="和谐社区，希望用不上" />;

  return (
    <div className="space-y-3">
      {rows.map((r) => (
        <div key={r.id} className="card flex items-center gap-3 p-3.5">
          <Avatar name={r.blocked.username} url={r.blocked.avatar_url} size={34} />
          <span className="flex-1 text-sm font-medium">{r.blocked.username}</span>
          <button onClick={() => unblock(r.id)} className="btn btn-secondary btn-sm">
            取消拉黑
          </button>
        </div>
      ))}
    </div>
  );
}

function Settings({ profile, onSaved }: { profile: Profile; onSaved: () => void }) {
  const { signOut } = useSession();
  const router = useRouter();
  const [anonName, setAnonName] = useState(profile.anonymous_name);
  const [bio, setBio] = useState(profile.bio ?? "");
  const [avatarUrl, setAvatarUrl] = useState(profile.avatar_url);
  const [newPwd, setNewPwd] = useState("");
  const [pwd2, setPwd2] = useState("");

  const saveProfile = async () => {
    const { error } = await supabase()
      .from("profiles")
      .update({ anonymous_name: anonName.trim() || "匿名同学", bio, avatar_url: avatarUrl })
      .eq("id", profile.id);
    if (error) {
      toast.error("保存失败：" + error.message);
      return;
    }
    toast.success("资料已保存");
    onSaved();
  };

  const changePwd = async () => {
    if (newPwd.length < 6) {
      toast.error("新密码至少 6 位");
      return;
    }
    if (newPwd !== pwd2) {
      toast.error("两次输入不一致");
      return;
    }
    const { error } = await supabase().auth.updateUser({ password: newPwd });
    if (error) {
      toast.error("修改失败：" + error.message);
      return;
    }
    setNewPwd("");
    setPwd2("");
    toast.success("密码已修改");
  };

  return (
    <div className="space-y-4">
      <div className="card space-y-3.5 p-4">
        <p className="flex items-center gap-1.5 text-sm font-semibold">
          <SettingsIcon size={15} className="text-text2" /> 基础资料
        </p>
        <div className="flex items-center gap-3">
          <Avatar name={profile.username} url={avatarUrl} size={52} />
          <AvatarUploader
            userId={profile.id}
            onUpdated={(url) => {
              setAvatarUrl(url);
              onSaved();
            }}
          />
        </div>
        <p className="text-[11px] text-text2">支持 JPG / PNG / WebP，≤5MB，上传时可裁剪为正方形</p>
        <div>
          <label className="mb-1 block text-xs font-medium">匿名昵称（匿名发帖时显示）</label>
          <input value={anonName} onChange={(e) => setAnonName(e.target.value)} className="input-base w-full px-3 py-2 text-[13px]" />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium">个性签名</label>
          <textarea value={bio} onChange={(e) => setBio(e.target.value)} className="input-base h-20 w-full resize-none px-3 py-2 text-[13px]" maxLength={100} />
        </div>
        <button onClick={saveProfile} className="btn btn-primary btn-sm">
          保存资料
        </button>
      </div>

      <div className="card space-y-3 p-4">
        <p className="flex items-center gap-1.5 text-sm font-semibold">
          <KeyRound size={15} className="text-text2" /> 修改密码
        </p>
        <input
          type="password"
          value={newPwd}
          onChange={(e) => setNewPwd(e.target.value)}
          placeholder="新密码（至少 6 位）"
          className="input-base w-full px-3 py-2 text-[13px]"
          autoComplete="new-password"
        />
        <input
          type="password"
          value={pwd2}
          onChange={(e) => setPwd2(e.target.value)}
          placeholder="再输一遍"
          className="input-base w-full px-3 py-2 text-[13px]"
          autoComplete="new-password"
        />
        <button onClick={changePwd} className="btn btn-secondary btn-sm">
          修改密码
        </button>
      </div>

      <div className="card p-4">
        <p className="text-sm font-semibold">退出登录</p>
        <p className="mt-0.5 mb-3 text-xs text-text2">
          当前账号：{profile.username}（{toEmail(profile.username).replace(/@.*/, "@***")}）
        </p>
        <ConfirmButton
          onConfirm={async () => {
            await signOut();
            router.push("/login");
          }}
          title="退出登录"
          message="确定要退出吗？草稿会保留。"
          className="btn btn-danger btn-sm"
        >
          <LogOut size={13} /> 退出
        </ConfirmButton>
      </div>
    </div>
  );
}
