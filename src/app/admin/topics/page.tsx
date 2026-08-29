"use client";

import { toast } from "sonner";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { WeeklyTopic } from "@/lib/types";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { Empty, Spinner, Tag } from "@/components/ui";
import { formatDate } from "@/lib/utils";

export default function AdminTopicsPage() {
  const { user } = useSession();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [start, setStart] = useState(() => new Date().toISOString().slice(0, 10));
  const [end, setEnd] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d.toISOString().slice(0, 10);
  });
  const [busy, setBusy] = useState(false);

  const qc = useQueryClient();
  const { data: topics, isLoading } = useQuery({
    queryKey: ["adminTopics"],
    queryFn: async () => {
      const { data } = await supabase().from("weekly_topics").select("*").order("start_date", { ascending: false });
      return ((data as WeeklyTopic[]) ?? []) as WeeklyTopic[] | null;
    },
  });

  const create = async () => {
    if (!title.trim()) return toast.error("话题标题不能为空");
    if (end < start) return toast.error("结束时间不能早于开始时间");
    setBusy(true);
    try {
      const { error } = await supabase().from("weekly_topics").insert({
        title: title.trim(),
        description,
        start_date: start,
        end_date: end,
        created_by: user?.id,
      });
      if (error) throw error;
      toast("话题已发布，首页横幅会展示进行中的话题");
      setTitle("");
      setDescription("");
      await qc.invalidateQueries({ queryKey: ["adminTopics"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "发布失败");
    } finally {
      setBusy(false);
    }
  };

  const toggleActive = async (t: WeeklyTopic) => {
    const { error } = await supabase().from("weekly_topics").update({ is_active: !t.is_active }).eq("id", t.id);
    if (error) return toast.error("操作失败");
    await qc.invalidateQueries({ queryKey: ["adminTopics"] });
  };

  const remove = async (t: WeeklyTopic) => {
    const { error } = await supabase().from("weekly_topics").delete().eq("id", t.id);
    if (error) return toast.error("删除失败");
    toast("话题已删除");
    await qc.invalidateQueries({ queryKey: ["adminTopics"] });
  };

  if (!topics) return <Spinner />;

  return (
    <div className="space-y-4">
      <h1 className="text-lg font-semibold tracking-tight">每周话题挑战</h1>

      <div className="card p-4 space-y-2.5">
        <p className="font-bold text-sm">➕ 发布新话题</p>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="话题标题，如：你最难忘的一次考试" className="input-card px-3 py-2 text-sm w-full" />
        <textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="话题说明（可选）" className="input-card px-3 py-2 text-sm w-full h-16 resize-none" />
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <label className="text-xs font-bold">开始</label>
          <input type="date" value={start} onChange={(e) => setStart(e.target.value)} className="input-card px-2 py-1.5 text-sm" />
          <label className="text-xs font-bold">结束</label>
          <input type="date" value={end} onChange={(e) => setEnd(e.target.value)} className="input-card px-2 py-1.5 text-sm" />
          <button onClick={create} disabled={busy} className="btn-card btn-primary px-5 py-1.5 text-sm ml-auto">
            {busy ? "发布中…" : "发布话题"}
          </button>
        </div>
      </div>

      {topics.length === 0 ? (
        <Empty text="还没有发布过话题" />
      ) : (
        <div className="space-y-3">
          {topics.map((t) => {
            const now = new Date().toISOString().slice(0, 10);
            const running = t.is_active && now >= t.start_date && now <= t.end_date;
            return (
              <div key={t.id} className="card p-4">
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  {running ? <Tag color="#F0564A">进行中</Tag> : <Tag color="#9b958b">{t.is_active ? "未开始/已结束" : "已下线"}</Tag>}
                  <span className="text-xs text-inksoft">
                    {formatDate(t.start_date)} ~ {formatDate(t.end_date)}
                  </span>
                </div>
                <p className="font-bold text-sm">{t.title}</p>
                {t.description && <p className="text-xs text-inksoft mt-0.5">{t.description}</p>}
                <div className="flex gap-2 mt-2.5">
                  <button onClick={() => toggleActive(t)} className="btn-card btn-secondary px-3 py-1 text-xs">
                    {t.is_active ? "下线" : "上线"}
                  </button>
                  <button onClick={() => remove(t)} className="btn-card btn-danger !text-red px-3 py-1 text-xs">
                    删除
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
