"use client";

import { toast } from "sonner";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { Board } from "@/lib/types";
import { supabase } from "@/lib/supabase";
import { Empty, Spinner, ConfirmButton } from "@/components/ui";

const EMPTY = { name: "", description: "", icon: "💬", color: "#FF8A00", type: "normal", sort_order: 0 };

export default function AdminBoardsPage() {
  const [form, setForm] = useState({ ...EMPTY });
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const qc = useQueryClient();
  const { data: boards, isLoading } = useQuery({
    queryKey: ["adminBoards"],
    queryFn: async () => {
      const { data } = await supabase().from("boards").select("*").order("sort_order");
      return ((data as Board[]) ?? []) as Board[] | null;
    },
  });

  const save = async () => {
    if (!form.name.trim()) return toast.error("板块名称不能为空");
    setBusy(true);
    try {
      const payload = {
        name: form.name.trim(),
        description: form.description,
        icon: form.icon || "💬",
        color: form.color,
        type: form.type,
        sort_order: Number(form.sort_order) || 0,
      };
      const { error } = editing
        ? await supabase().from("boards").update(payload).eq("id", editing)
        : await supabase().from("boards").insert(payload);
      if (error) throw error;
      toast(editing ? "板块已更新" : "板块已创建");
      setForm({ ...EMPTY });
      setEditing(null);
      await qc.invalidateQueries({ queryKey: ["adminBoards"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "保存失败");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (b: Board) => {
    const { error } = await supabase().from("boards").delete().eq("id", b.id);
    if (error) return toast.error("删除失败（板块下有帖子时无法删）：" + error.message);
    toast("板块已删除");
    await qc.invalidateQueries({ queryKey: ["adminBoards"] });
  };

  if (!boards) return <Spinner />;

  return (
    <div className="space-y-4">
      <h1 className="text-lg font-semibold tracking-tight">板块管理</h1>

      <div className="card p-4 space-y-2.5">
        <p className="font-bold text-sm">{editing ? "编辑板块" : "新建板块"}</p>
        <div className="grid sm:grid-cols-4 gap-2">
          <input value={form.icon} onChange={(e) => setForm({ ...form, icon: e.target.value })} placeholder="图标 emoji" className="input-card px-3 py-2 text-sm" />
          <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="板块名称" className="input-card px-3 py-2 text-sm sm:col-span-1" />
          <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} className="input-card px-3 py-2 text-sm">
            <option value="normal">普通</option>
            <option value="lost_found">失物招领</option>
            <option value="marketplace">二手交易</option>
            <option value="treehole">树洞（强制匿名）</option>
          </select>
          <div className="flex gap-2 items-center">
            <input type="color" value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} className="h-9 w-10 rounded border border-bd btn-secondary" aria-label="板块颜色" />
            <input type="number" value={form.sort_order} onChange={(e) => setForm({ ...form, sort_order: Number(e.target.value) })} placeholder="排序" className="input-card px-2 py-2 text-sm w-20" />
          </div>
        </div>
        <input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="板块简介" className="input-card px-3 py-2 text-sm w-full" />
        <div className="flex gap-2">
          <button onClick={save} disabled={busy} className="btn-card btn-primary px-5 py-1.5 text-sm">
            {busy ? "保存中…" : editing ? "保存修改" : "创建板块"}
          </button>
          {editing && (
            <button
              onClick={() => {
                setEditing(null);
                setForm({ ...EMPTY });
              }}
              className="btn-card btn-secondary px-4 py-1.5 text-sm"
            >
              取消
            </button>
          )}
        </div>
      </div>

      {boards.length === 0 ? (
        <Empty text="还没有板块" />
      ) : (
        <div className="space-y-3">
          {boards.map((b) => (
            <div key={b.id} className="card p-4 flex items-center gap-3">
              <span className="text-2xl">{b.icon}</span>
              <div className="flex-1 min-w-0">
                <p className="font-bold text-sm">
                  {b.name}
                  <span className="ml-2 text-xs text-inksoft">#{b.sort_order} · {b.type}</span>
                </p>
                <p className="text-xs text-inksoft truncate">{b.description}</p>
              </div>
              <button
                onClick={() => {
                  setEditing(b.id);
                  setForm({ name: b.name, description: b.description ?? "", icon: b.icon, color: b.color, type: b.type, sort_order: b.sort_order });
                }}
                className="btn-card btn-secondary px-3 py-1 text-xs"
              >
                编辑
              </button>
              <ConfirmButton
                onConfirm={() => remove(b)}
                title="删除板块"
                message={`删除「${b.name}」？板块下的帖子会一起消失，慎点！`}
                className="btn-card btn-danger !text-red px-3 py-1 text-xs"
              >
                删除
              </ConfirmButton>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
