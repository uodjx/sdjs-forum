"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { BarChart3, Check } from "lucide-react";
import type { Poll, PollOption } from "@/lib/types";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

export function PollBox({
  poll,
  myOptionId,
  onVoted,
}: {
  poll: Poll;
  myOptionId: string | null;
  onVoted?: () => void;
}) {
  const { user } = useSession();
  const router = useRouter();
  const [my, setMy] = useState<string | null>(myOptionId);
  const [options, setOptions] = useState<PollOption[]>(poll.poll_options);
  const [busy, setBusy] = useState(false);
  const [revealed, setRevealed] = useState(myOptionId !== null);

  const total = options.reduce((s, o) => s + o.vote_count, 0);

  const vote = async (optionId: string) => {
    if (!user) {
      toast.error("请先登录后投票");
      router.push("/login");
      return;
    }
    if (my || busy) return;
    setBusy(true);
    try {
      const { error } = await supabase().from("poll_votes").insert({
        poll_id: poll.id,
        option_id: optionId,
        user_id: user.id,
      });
      if (error) {
        if (error.message.includes("duplicate")) {
          // 已投过票：以数据库为准展示结果
          setRevealed(true);
          toast("你已经投过票了", { icon: "ℹ️" });
          return;
        }
        throw error;
      }
      setOptions((os) => os.map((o) => (o.id === optionId ? { ...o, vote_count: o.vote_count + 1 } : o)));
      setMy(optionId);
      setRevealed(true);
      onVoted?.();
    } catch {
      toast.error("投票失败，请重试");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-lg border border-bd bg-surface2/60 p-4">
      <p className="mb-3 flex items-center gap-1.5 text-sm font-semibold">
        <BarChart3 size={15} className="text-brand" />
        {poll.question}
      </p>
      <div className="space-y-1.5">
        {options
          .slice()
          .sort((a, b) => a.sort_order - b.sort_order)
          .map((o) => {
            const pct = total > 0 ? Math.round((o.vote_count / total) * 100) : 0;
            const isMine = my === o.id;
            if (!revealed) {
              return (
                <button
                  key={o.id}
                  onClick={() => vote(o.id)}
                  disabled={busy}
                  className="btn btn-secondary h-auto w-full justify-start py-2 text-[13px]"
                >
                  {o.option_text}
                </button>
              );
            }
            return (
              <div
                key={o.id}
                className={cn(
                  "relative overflow-hidden rounded-lg border px-3 py-2 text-[13px]",
                  isMine ? "border-brand" : "border-bd"
                )}
              >
                <div className="absolute inset-y-0 left-0 bg-brand/10 transition-[width] duration-500" style={{ width: `${pct}%` }} />
                <div className="relative flex items-center justify-between font-medium">
                  <span className="flex items-center gap-1.5">
                    {isMine && <Check size={13} className="text-brand" />}
                    {o.option_text}
                  </span>
                  <span className="tnum text-xs font-normal text-text2">
                    {o.vote_count} 票 · {pct}%
                  </span>
                </div>
              </div>
            );
          })}
      </div>
      <p className="tnum mt-2.5 text-center text-[11px] text-text2">
        {revealed ? `共 ${total} 人参与投票` : "投票后查看实时结果"}
      </p>
    </div>
  );
}
