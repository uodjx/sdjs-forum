"use client";

import { useState } from "react";
import { REACTIONS } from "@/lib/constants";
import type { ReactionType, ReactionCounts } from "@/lib/types";
import { emptyCounts } from "@/lib/utils";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";

export type { ReactionCounts, ReactionType };
export { emptyCounts };

export function ReactionBar({
  targetType,
  targetId,
  counts,
  mine,
  compact = false,
  onNeedLogin,
}: {
  targetType: "post" | "comment";
  targetId: string;
  counts: ReactionCounts;
  mine: ReactionType | null;
  compact?: boolean;
  onNeedLogin?: () => void;
}) {
  const [local, setLocal] = useState(counts);
  const [my, setMy] = useState<ReactionType | null>(mine);
  const [busy, setBusy] = useState(false);

  const pick = async (rt: ReactionType) => {
    if (busy) return;
    setBusy(true);
    try {
      const uid = (await supabase().auth.getUser()).data.user?.id;
      if (!uid) {
        onNeedLogin?.();
        return;
      }
      const next: ReactionType | null = my === rt ? null : rt;
      if (my) await supabase().from("reactions").delete().match({ target_type: targetType, target_id: targetId, user_id: uid });
      if (next) {
        const { error } = await supabase().from("reactions").insert({
          target_type: targetType,
          target_id: targetId,
          user_id: uid,
          reaction_type: next,
        });
        if (error) throw error;
      }
      setLocal((c) => {
        const n = { ...c };
        if (my) n[my] = Math.max(0, n[my] - 1);
        if (next) n[next] += 1;
        return n;
      });
      setMy(next);
    } catch (e) {
      onNeedLogin?.();
      console.error(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label="表情反应">
      {REACTIONS.map((r) => {
        const active = my === r.key;
        const n = local[r.key];
        return (
          <button
            key={r.key}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              pick(r.key);
            }}
            disabled={busy}
            aria-pressed={active}
            aria-label={r.label}
            className={cn(
              "inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs transition-colors",
              compact && "px-1.5 py-0.5",
              active
                ? "border-brand bg-brandsoft text-brand"
                : "border-bd bg-surface text-text2 hover:border-bd-strong hover:bg-surface2"
            )}
          >
            <span>{r.emoji}</span>
            <span className={cn("tnum font-medium", n > 0 ? "text-text" : "text-text2")}>{n}</span>
          </button>
        );
      })}
    </div>
  );
}

// 卡片上的反应汇总（只读展示）
export function ReactionSummary({ counts }: { counts: ReactionCounts }) {
  const parts = REACTIONS.filter((r) => counts[r.key] > 0);
  if (parts.length === 0) return null;
  return (
    <span className="inline-flex items-center gap-1 text-xs text-text2">
      <span className="text-[13px]">
        {parts.map((p) => (
          <span key={p.key}>{p.emoji}</span>
        ))}
      </span>
      <span className="tnum">{parts.reduce((s, p) => s + counts[p.key], 0)}</span>
    </span>
  );
}
