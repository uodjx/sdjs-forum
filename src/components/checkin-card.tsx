"use client";

import Link from "next/link";
import { useState } from "react";
import { CalendarCheck, Flame } from "lucide-react";
import { useSession } from "@/lib/session";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function CheckinCard() {
  const { user, profile, refresh } = useSession();
  const [busy, setBusy] = useState(false);

  if (!user || !profile) {
    return (
      <div className="card p-4">
        <p className="flex items-center gap-1.5 text-sm font-semibold">
          <CalendarCheck size={15} className="text-brand" /> 每日签到
        </p>
        <p className="mt-1 mb-3 text-xs text-text2">登录后每天签到领积分，连续 7 天有额外奖励</p>
        <Link href="/login" className="btn btn-primary btn-sm w-full">
          去登录
        </Link>
      </div>
    );
  }

  const checked = profile.last_checkin_date === todayStr();
  const streak = profile.streak_count ?? 0;

  const doCheckin = async () => {
    if (busy || checked) return;
    setBusy(true);
    try {
      const { data, error } = await supabase().rpc("do_checkin");
      if (error) throw error;
      const r = data as { ok: boolean; message: string };
      if (r.ok) {
        toast.success(r.message);
        await refresh();
      } else {
        toast(r.message);
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "签到失败");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card p-4">
      <div className="mb-1 flex items-center justify-between">
        <p className="flex items-center gap-1.5 text-sm font-semibold">
          <CalendarCheck size={15} className="text-brand" /> 每日签到
        </p>
        <span className="tnum flex items-center gap-1 text-xs font-medium text-amber">
          <Flame size={12} /> 连续 {streak} 天
        </span>
      </div>
      <p className="mb-3 text-xs text-text2">
        {checked ? "明天再来，连续 7 天额外 +50 积分" : "每天 +10 积分，攒着换头像框"}
      </p>
      <button onClick={doCheckin} disabled={busy || checked} className={`btn btn-sm w-full ${checked ? "btn-secondary text-green" : "btn-primary"}`}>
        {checked ? "今日已签到" : busy ? "签到中…" : "签到 +10"}
      </button>
      <p className="mt-2 text-center text-[11px] text-text2">当前积分：{profile.points}</p>
    </div>
  );
}
