"use client";

import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Award, Search, Trash2 } from "lucide-react";
import type { Title, UserTitle } from "@/lib/types";
import { fetchUserTitles } from "@/lib/queries";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { Empty, Spinner, ConfirmButton, TitleTag } from "@/components/ui";
import { toast } from "sonner";

const COLORS = ["#4F46E5", "#DC2626", "#D97706", "#059669", "#0D9488", "#9F1239", "#71717A"];

export default function AdminTitlesPage() {
  const qc = useQueryClient();
  const [form, setForm] = useState({ name: "", color: COLORS[0], description: "" });
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const { data: titles, isLoading } = useQuery({
    queryKey: ["adminTitles"],
    queryFn: async () => {
      const { data } = await supabase().from("titles").select("*").order("created_at", { ascending: false });
      return ((data as Title[]) ?? []) as Title[] | null;
    },
  });

  const save = async () => {
    if (!form.name.trim()) {
      toast.error("称号名称不能为空");
      return;
    }
    setBusy(true);
    try {
      const payload = { name: form.name.trim(), color: form.color, description: form.description };
      const { error } = editing
        ? await supabase().from("titles").update(payload).eq("id", editing)
        : await supabase().from("titles").insert(payload);
      if (error) throw error;
      toast.success(editing ? "称号已更新" : "称号已创建");
      setForm({ name: "", color: COLORS[0], description: "" });
      setEditing(null);
      qc.invalidateQueries({ queryKey: ["adminTitles"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "保存失败");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (t: Title) => {
    const { error } = await supabase().from("titles").delete().eq("id", t.id);
    if (error) {
      toast.error("删除失败：" + error.message);
      return;
    }
    toast.success("称号已删除（持有者自动失去该称号）");
    qc.invalidateQueries({ queryKey: ["adminTitles"] });
  };

  return (
    <div className="space-y-4">
      <h1 className="text-lg font-semibold tracking-tight">称号管理</h1>

      <div className="card space-y-2.5 p-4">
        <p className="text-sm font-semibold">{editing ? "编辑称号" : "新建称号"}</p>
        <div className="flex flex-wrap gap-2">
          <input
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder="称号名称，如：社区守护者"
            className="input-base px-3 py-2 text-sm"
          />
          <div className="flex items-center gap-1">
            {COLORS.map((c) => (
              <button
                key={c}
                onClick={() => setForm({ ...form, color: c })}
                aria-label={`选择颜色 ${c}`}
                className="h-7 w-7 rounded-full border-2 transition-transform"
                style={{ background: c, borderColor: form.color === c ? "var(--text)" : "transparent", transform: form.color === c ? "scale(1.15)" : undefined }}
              />
            ))}
          </div>
        </div>
        <input
          value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
          placeholder="描述（可选，授予原因说明）"
          className="input-base w-full px-3 py-2 text-sm"
        />
        <div className="flex items-center gap-3">
          <button onClick={save} disabled={busy} className="btn btn-primary btn-sm">
            {busy ? "保存中…" : editing ? "保存修改" : "创建称号"}
          </button>
          {editing && (
            <button
              onClick={() => {
                setEditing(null);
                setForm({ name: "", color: COLORS[0], description: "" });
              }}
              className="btn btn-secondary btn-sm"
            >
              取消
            </button>
          )}
          {form.name && <TitleTag name={form.name} color={form.color} />}
        </div>
      </div>

      {!isLoading && titles && <GrantSection titles={titles} />}

      {isLoading ? (
        <Spinner />
      ) : !titles || titles.length === 0 ? (
        <Empty icon={<Award size={20} strokeWidth={1.75} />} text="还没有创建称号" hint="先在上面创建一枚，然后可以授予给用户" />
      ) : (
        <div className="space-y-2.5">
          <p className="text-sm font-semibold">称号列表（{titles.length}）</p>
          {titles.map((t) => (
            <div key={t.id} className="card flex flex-wrap items-center gap-3 p-3.5">
              <TitleTag name={t.name} color={t.color} />
              {t.description && <span className="min-w-0 flex-1 truncate text-xs text-text2">{t.description}</span>}
              <button
                onClick={() => {
                  setEditing(t.id);
                  setForm({ name: t.name, color: t.color, description: t.description ?? "" });
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                className="btn btn-secondary btn-sm"
              >
                编辑
              </button>
              <ConfirmButton
                onConfirm={() => remove(t)}
                title="删除称号"
                message={`删除「${t.name}」？所有持有者将失去该称号。`}
                className="btn btn-danger btn-sm"
              >
                <Trash2 size={13} /> 删除
              </ConfirmButton>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// 授予/撤销：搜索用户 → 勾选称号
function GrantSection({ titles }: { titles: Title[] }) {
  const [keyword, setKeyword] = useState("");
  const [selectedUser, setSelectedUser] = useState<{ id: string; username: string } | null>(null);
  const [userTitles, setUserTitles] = useState<UserTitle[] | null>(null);
  const [busy, setBusy] = useState(false);

  const { data: results, isFetching } = useQuery({
    queryKey: ["adminUserSearch", keyword],
    queryFn: async () => {
      if (!keyword.trim()) return [];
      const { data } = await supabase()
        .from("profiles")
        .select("id, username")
        .ilike("username", `%${keyword.trim()}%`)
        .limit(8);
      return ((data ?? []) as { id: string; username: string }[]) ?? [];
    },
    enabled: keyword.trim().length > 0,
  });

  useEffect(() => {
    if (!selectedUser) {
      // 换人时清空已加载的称号
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setUserTitles(null);
      return;
    }
    fetchUserTitles(selectedUser.id).then(setUserTitles);
  }, [selectedUser]);

  const has = (titleId: string) => (userTitles ?? []).some((ut) => ut.title_id === titleId);

  const toggle = async (titleId: string) => {
    if (!selectedUser) return;
    setBusy(true);
    try {
      if (has(titleId)) {
        await supabase()
          .from("user_titles")
          .delete()
          .match({ user_id: selectedUser.id, title_id: titleId });
        toast.success("已撤销");
      } else {
        await supabase().from("user_titles").insert({ user_id: selectedUser.id, title_id: titleId });
        toast.success("已授予");
      }
      setUserTitles(await fetchUserTitles(selectedUser.id));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "操作失败");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card space-y-3 p-4">
      <p className="text-sm font-semibold">授予 / 撤销称号</p>
      {!selectedUser ? (
        <>
          <div className="relative">
            <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-text2" />
            <input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="搜索用户名…"
              className="input-base w-full px-8 py-2 text-sm"
            />
          </div>
          {isFetching && <Spinner label="搜索中…" />}
          {(results ?? []).map((u) => (
            <button
              key={u.id}
              onClick={() => setSelectedUser(u)}
              className="btn btn-secondary btn-sm w-full justify-start"
            >
              {u.username}
            </button>
          ))}
          {keyword.trim() && !isFetching && (results ?? []).length === 0 && (
            <p className="text-xs text-text2">没有匹配的用户</p>
          )}
        </>
      ) : (
        <>
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium">{selectedUser.username}</span>
            <button onClick={() => setSelectedUser(null)} className="btn btn-ghost btn-sm text-text2">
              换人
            </button>
          </div>
          {userTitles === null ? (
            <Spinner />
          ) : (
            <div className="space-y-2">
              {titles.map((t) => (
                <label key={t.id} className="flex cursor-pointer items-center gap-2.5 text-sm">
                  <input
                    type="checkbox"
                    checked={has(t.id)}
                    disabled={busy}
                    onChange={() => toggle(t.id)}
                    className="accent-[var(--brand)]"
                  />
                  <TitleTag name={t.name} color={t.color} />
                </label>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
