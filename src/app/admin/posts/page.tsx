"use client";

import { toast } from "sonner";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { Post } from "@/lib/types";
import { supabase } from "@/lib/supabase";
import { Empty, Spinner, ConfirmButton, Tag } from "@/components/ui";
import { timeAgo, cn } from "@/lib/utils";

export default function AdminPostsPage() {
  const [status, setStatus] = useState<"published" | "pending" | "deleted">("published");
  const [keyword, setKeyword] = useState("");
  const qc = useQueryClient();

  const { data: posts, isLoading } = useQuery({
    queryKey: ["adminPosts", status, keyword],
    queryFn: async () => {
      let q = supabase()
        .from("posts")
        .select("*, profiles(username,anonymous_name), boards(name,icon)")
        .eq("status", status)
        .order("created_at", { ascending: false })
        .limit(50);
      if (keyword.trim()) q = q.ilike("title", `%${keyword.trim()}%`);
      const { data, error } = await q;
      if (error) throw new Error(error.message);
      return ((data as unknown as Post[]) ?? []) as Post[] | null;
    },
  });

  const act = async (id: string, fields: Partial<Post>, label: string) => {
    const { error } = await supabase().from("posts").update(fields).eq("id", id);
    if (error) return toast.error("操作失败：" + error.message);
    toast(label);
    await qc.invalidateQueries({ queryKey: ["adminPosts"] });
  };

  const tabs = [
    { key: "published", label: "正常" },
    { key: "pending", label: "待审核" },
    { key: "deleted", label: "已删除" },
  ] as const;

  return (
    <div className="space-y-4">
      <h1 className="text-lg font-semibold tracking-tight">帖子管理</h1>

      <div className="flex flex-wrap gap-2 items-center">
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => setStatus(t.key)}
            className={cn("btn-card px-3 py-1.5 text-sm", status === t.key ? "border-brand bg-brandsoft text-brand" : "btn-secondary")}
          >
            {t.label}
          </button>
        ))}
        <input
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          placeholder="按标题搜索"
          className="input-card px-3 py-1.5 text-sm w-44 ml-auto"
        />
      </div>

      {!posts ? (
        <Spinner />
      ) : posts.length === 0 ? (
        <Empty text="该状态下没有帖子" />
      ) : (
        <div className="space-y-3">
          {posts.map((p) => (
            <div key={p.id} className="card p-4">
              <div className="flex flex-wrap items-center gap-2 text-xs text-inksoft mb-1">
                <Tag color="#9775FA">
                  {p.boards?.icon} {p.boards?.name}
                </Tag>
                <span>
                  作者：{p.is_anonymous ? `${p.profiles?.anonymous_name ?? "匿名"}（真实：${p.profiles?.username}）` : p.profiles?.username}
                </span>
                <span>{timeAgo(p.created_at)}</span>
                {p.is_pinned && <Tag color="#F0564A">置顶</Tag>}
                {p.is_essence && <Tag color="#FFD43B">精华</Tag>}
              </div>
              <p className="font-bold text-sm">{p.title}</p>
              {p.content && <p className="text-xs text-inksoft mt-1 clamp-2">{p.content}</p>}
              <div className="flex flex-wrap gap-2 mt-2.5">
                <button onClick={() => act(p.id, { is_pinned: !p.is_pinned }, "已更新")} className="btn-card btn-secondary px-2.5 py-1 text-xs">
                  {p.is_pinned ? "取消置顶" : "置顶"}
                </button>
                <button onClick={() => act(p.id, { is_essence: !p.is_essence }, "已更新")} className="btn-card btn-secondary px-2.5 py-1 text-xs">
                  {p.is_essence ? "取消精华" : "加精华"}
                </button>
                {status === "pending" && (
                  <button onClick={() => act(p.id, { status: "published" }, "已通过审核")} className="btn-card btn-secondary !text-green px-2.5 py-1 text-xs">
                    通过
                  </button>
                )}
                {status !== "deleted" ? (
                  <ConfirmButton
                    onConfirm={() => act(p.id, { status: "deleted" }, "已删除")}
                    title="删除帖子"
                    message={`删除「${p.title}」？`}
                    className="btn-card btn-danger !text-red px-2.5 py-1 text-xs"
                  >
                    删除
                  </ConfirmButton>
                ) : (
                  <button onClick={() => act(p.id, { status: "published" }, "已恢复")} className="btn-card btn-secondary px-2.5 py-1 text-xs">
                    ♻️ 恢复
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
