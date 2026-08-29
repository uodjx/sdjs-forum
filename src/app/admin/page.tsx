"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { AlertCircle, FileText, Flag, Users } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { Skeleton } from "@/components/ui";
import { cn } from "@/lib/utils";

export default function AdminHome() {
  const { data: stats, isLoading } = useQuery({
    queryKey: ["adminStats"],
    queryFn: async () => {
      const [u, p, pd, r] = await Promise.all([
        supabase().from("profiles").select("id", { count: "exact", head: true }),
        supabase().from("posts").select("id", { count: "exact", head: true }).eq("status", "published"),
        supabase().from("posts").select("id", { count: "exact", head: true }).eq("status", "pending"),
        supabase().from("reports").select("id", { count: "exact", head: true }).eq("status", "pending"),
      ]);
      return {
        users: u.count ?? 0,
        posts: p.count ?? 0,
        pending: pd.count ?? 0,
        reports: r.count ?? 0,
      };
    },
    refetchInterval: 60000,
  });

  if (isLoading || !stats)
    return (
      <div className="grid max-w-xl grid-cols-2 gap-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-28 rounded-[10px]" />
        ))}
      </div>
    );

  const cards = [
    { label: "注册用户", value: stats.users, icon: Users, href: "/admin/users", warn: false },
    { label: "已发布帖子", value: stats.posts, icon: FileText, href: "/admin/posts", warn: false },
    { label: "待审核内容", value: stats.pending, icon: AlertCircle, href: "/admin/posts", warn: stats.pending > 0 },
    { label: "待处理举报", value: stats.reports, icon: Flag, href: "/admin/reports", warn: stats.reports > 0 },
  ];

  return (
    <div>
      <h1 className="mb-4 text-lg font-semibold tracking-tight">后台总览</h1>
      <div className="grid max-w-xl grid-cols-2 gap-4">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <Link key={c.label} href={c.href} className="card card-hover p-4">
              <div className="mb-2 flex items-center justify-between">
                <Icon size={16} className={c.warn ? "text-red" : "text-text2"} />
                {c.warn && <span className="h-1.5 w-1.5 rounded-full bg-red" />}
              </div>
              <div className={cn("tnum text-3xl font-semibold tracking-tight", c.warn && "text-red")}>{c.value}</div>
              <div className="mt-0.5 text-xs text-text2">{c.label}</div>
            </Link>
          );
        })}
      </div>
      {(stats.pending > 0 || stats.reports > 0) && (
        <div className="card mt-5 max-w-xl border-amber/40 p-4">
          <p className="text-sm font-medium">有待办事项</p>
          <p className="mt-1 text-[13px] text-text2">
            {stats.pending > 0 && `有 ${stats.pending} 条内容卡在敏感词审核，`}
            {stats.reports > 0 && `有 ${stats.reports} 条举报待处理，`}
            快去处理吧。
          </p>
        </div>
      )}
    </div>
  );
}
