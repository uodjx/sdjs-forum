"use client";

import { toast } from "sonner";

import { useEffect, useState } from "react";
import { Award } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { Profile, Title, UserTitle } from "@/lib/types";
import { fetchUserTitles } from "@/lib/queries";
import { supabase } from "@/lib/supabase";
import { Empty, Spinner, ConfirmButton, Avatar, TitleTag } from "@/components/ui";
import { formatDate, cn } from "@/lib/utils";

export default function AdminUsersPage() {
  const [keyword, setKeyword] = useState("");
  const qc = useQueryClient();

  const { data: users, isLoading } = useQuery({
    queryKey: ["adminUsers", keyword],
    queryFn: async () => {
      let q = supabase()
        .from("profiles")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100);
      if (keyword.trim()) q = q.ilike("username", `%${keyword.trim()}%`);
      const { data, error } = await q;
      if (error) throw new Error(error.message);
      return ((data as Profile[]) ?? []) as Profile[] | null;
    },
  });

  const updateUser = async (target: Profile, fields: { role?: string; banned?: boolean; reason?: string }) => {
    const { error } = await supabase().rpc("admin_update_user", {
      target: target.id,
      p_role: fields.role ?? null,
      p_banned: fields.banned ?? null,
      p_reason: fields.reason ?? null,
    });
    if (error) return toast.error("操作失败：" + error.message);
    toast("已更新");
    await qc.invalidateQueries({ queryKey: ["adminUsers"] });
  };

  return (
    <div className="space-y-4">
      <h1 className="text-lg font-semibold tracking-tight">用户管理</h1>
      <input
        value={keyword}
        onChange={(e) => setKeyword(e.target.value)}
        placeholder="按用户名搜索"
        className="input-card px-3 py-1.5 text-sm w-56"
      />
      {!users ? (
        <Spinner />
      ) : users.length === 0 ? (
        <Empty text="没有找到用户" />
      ) : (
        <div className="space-y-3">
          {users.map((u) => (
            <div key={u.id} className="card p-4">
              <div className="flex flex-wrap items-center gap-3">
                <Avatar name={u.username} url={u.avatar_url} size={40} />
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-sm">{u.username}</span>
                    <span className={cn("text-[10px] font-medium rounded-full px-2 py-0.5 border border-bd",
                      u.role === "admin" ? "btn-danger !text-red" : u.role === "moderator" ? "border-amber/50 text-amber" : "bg-surface2")}>
                      {u.role === "admin" ? "管理员" : u.role === "moderator" ? "版主" : "普通用户"}
                    </span>
                    {u.is_banned && (
                      <span className="text-[10px] font-bold text-red border border-red/50 rounded-full px-2">
                        已封禁{u.ban_reason ? `：${u.ban_reason}` : ""}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-text2 mt-0.5">
                    Lv.{u.level} · 积分 {u.points} · 加入于 {formatDate(u.created_at)}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 mt-2.5">
                {u.role !== "moderator" && u.role !== "admin" && (
                  <button onClick={() => updateUser(u, { role: "moderator" })} className="btn-secondary px-2.5 py-1 text-xs">
                    设为版主
                  </button>
                )}
                {u.role === "moderator" && (
                  <button onClick={() => updateUser(u, { role: "user" })} className="btn-secondary px-2.5 py-1 text-xs">
                    取消版主
                  </button>
                )}
                {!u.is_banned ? (
                  <ConfirmButton
                    onConfirm={() => updateUser(u, { banned: true, reason: "违反社区公约" })}
                    title="封禁用户"
                    message={`封禁 ${u.username}？封禁后无法发帖、评论和私信。`}
                    className="btn-card btn-danger !text-red px-2.5 py-1 text-xs"
                  >
                    封禁
                  </ConfirmButton>
                ) : (
                  <button onClick={() => updateUser(u, { banned: false })} className="btn-secondary !text-green px-2.5 py-1 text-xs">
                    解封
                  </button>
                )}
              </div>
              <UserTitleEditor userId={u.id} onChanged={() => qc.invalidateQueries({ queryKey: ["adminUsers"] })} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}


// 用户称号编辑：展开后勾选/取消该用户持有的称号
function UserTitleEditor({ userId, onChanged }: { userId: string; onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const [titles, setTitles] = useState<Title[] | null>(null);
  const [userTitles, setUserTitles] = useState<UserTitle[] | null>(null);
  const [busy, setBusy] = useState(false);

  const loadAll = async () => {
    const [t, ut] = await Promise.all([
      supabase().from("titles").select("*").order("created_at", { ascending: false }),
      fetchUserTitles(userId),
    ]);
    setTitles((t.data as Title[]) ?? []);
    setUserTitles(ut);
  };

  useEffect(() => {
    if (open && titles === null) {
      // eslint-disable-next-line react-hooks/exhaustive-deps
      loadAll();
    }
  }, [open]);

  const toggle = async (titleId: string) => {
    setBusy(true);
    try {
      const held = (userTitles ?? []).some((ut) => ut.title_id === titleId);
      if (held) {
        await supabase().from("user_titles").delete().match({ user_id: userId, title_id: titleId });
        toast.success("已撤销称号");
      } else {
        await supabase().from("user_titles").insert({ user_id: userId, title_id: titleId });
        toast.success("已授予称号");
      }
      setUserTitles(await fetchUserTitles(userId));
      onChanged();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "操作失败");
    } finally {
      setBusy(false);
    }
  };

  const heldIds = new Set((userTitles ?? []).map((ut) => ut.title_id));

  return (
    <div className="mt-2">
      <button onClick={() => setOpen((v) => !v)} className="btn btn-ghost btn-sm text-text2">
        <Award size={12} /> 称号 {userTitles ? `（持有 ${userTitles.length}）` : ""}
      </button>
      {open && (titles === null || userTitles === null ? (
        <Spinner />
      ) : titles.length === 0 ? (
        <p className="mt-1 text-xs text-text2">还没有创建称号，先去「称号管理」创建</p>
      ) : (
        <div className="mt-1.5 space-y-1.5">
          {titles.map((t) => (
            <label key={t.id} className="flex cursor-pointer items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={heldIds.has(t.id)}
                disabled={busy}
                onChange={() => toggle(t.id)}
                className="accent-[var(--brand)]"
              />
              <TitleTag name={t.name} color={t.color} size="xs" />
            </label>
          ))}
        </div>
      ))}
    </div>
  );
}
