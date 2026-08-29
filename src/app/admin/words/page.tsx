"use client";

import { toast } from "sonner";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { SensitiveWord } from "@/lib/types";
import { supabase } from "@/lib/supabase";
import { Empty, Spinner, Tag } from "@/components/ui";

export default function AdminWordsPage() {
  const [word, setWord] = useState("");
  const [level, setLevel] = useState<"block" | "review">("review");
  const [busy, setBusy] = useState(false);
  const qc = useQueryClient();

  const { data: words, isLoading } = useQuery({
    queryKey: ["adminWords"],
    queryFn: async () => {
      const { data } = await supabase().from("sensitive_words").select("*").order("created_at", { ascending: false });
      return ((data as SensitiveWord[]) ?? []) as SensitiveWord[] | null;
    },
  });

  const add = async () => {
    if (!word.trim()) return toast.error("输入要添加的词");
    setBusy(true);
    try {
      const { error } = await supabase().from("sensitive_words").insert({ word: word.trim(), level });
      if (error) {
        if (error.message.includes("duplicate")) throw new Error("这个词已经在词库里了");
        throw error;
      }
      setWord("");
      toast("已加入词库");
      await qc.invalidateQueries({ queryKey: ["adminWords"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "添加失败");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (w: SensitiveWord) => {
    const { error } = await supabase().from("sensitive_words").delete().eq("id", w.id);
    if (error) return toast.error("删除失败");
    await qc.invalidateQueries({ queryKey: ["adminWords"] });
  };

  if (!words) return <Spinner />;

  return (
    <div className="space-y-4">
      <h1 className="text-lg font-semibold tracking-tight">敏感词库</h1>
      <p className="text-sm text-inksoft">
        命中「直接拦截」的帖子/评论会被自动拦截；命中「转审核」的进入待审核队列，由人工决定。
      </p>

      <div className="card p-4 space-y-2.5">
        <div className="flex flex-wrap gap-2 items-center">
          <input
            value={word}
            onChange={(e) => setWord(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && add()}
            placeholder="输入敏感词"
            className="input-card px-3 py-2 text-sm flex-1 min-w-40"
          />
          <select value={level} onChange={(e) => setLevel(e.target.value as "block" | "review")} className="input-card px-3 py-2 text-sm">
            <option value="review">转审核</option>
            <option value="block">直接拦截</option>
          </select>
          <button onClick={add} disabled={busy} className="btn-card btn-primary px-5 py-2 text-sm">
            添加
          </button>
        </div>
      </div>

      {words.length === 0 ? (
        <Empty text="词库是空的" hint="加一些词试试，比如「代开发票」" />
      ) : (
        <div className="card p-4 flex flex-wrap gap-2">
          {words.map((w) => (
            <span
              key={w.id}
              className="inline-flex items-center gap-1.5 rounded-full border border-bd px-3 py-1 text-sm btn-secondary"
            >
              <Tag color={w.level === "block" ? "#F0564A" : "#FFD43B"}>{w.level === "block" ? "拦截" : "审核"}</Tag>
              {w.word}
              <button onClick={() => remove(w)} className="text-red font-bold" aria-label={`删除 ${w.word}`}>
                ✕
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
