"use client";

import { toast } from "sonner";

import Link from "next/link";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { Report } from "@/lib/types";
import { supabase } from "@/lib/supabase";
import { Empty, Spinner, Tag } from "@/components/ui";
import { timeAgo, cn } from "@/lib/utils";

export default function AdminReportsPage() {
  const [tab, setTab] = useState<"pending" | "resolved" | "dismissed">("pending");
  const qc = useQueryClient();

  const { data: reports, isLoading } = useQuery({
    queryKey: ["adminReports", tab],
    queryFn: async () => {
      const { data, error } = await supabase()
        .from("reports")
        .select("*, reporter:profiles!reports_reporter_id_fkey(username)")
        .eq("status", tab)
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw new Error(error.message);
      return ((data as unknown as (Report & { reporter?: string })[]) ?? []) as (Report & { reporter?: string })[] | null;
    },
  });

  const handle = async (r: Report, status: "resolved" | "dismissed") => {
    const { error } = await supabase()
      .from("reports")
      .update({ status, handled_at: new Date().toISOString() })
      .eq("id", r.id);
    if (error) return toast.error("操作失败：" + error.message);
    toast(status === "resolved" ? "已处理" : "已忽略");
    await qc.invalidateQueries({ queryKey: ["adminReports"] });
  };

  const deleteTarget = async (r: Report) => {
    if (r.target_type === "post") {
      const { error } = await supabase().from("posts").update({ status: "deleted" }).eq("id", r.target_id);
      if (error) return toast.error("删除失败：" + error.message);
    } else if (r.target_type === "comment") {
      const { error } = await supabase().from("comments").delete().eq("id", r.target_id);
      if (error) return toast.error("删除失败：" + error.message);
    }
    await handle(r, "resolved");
    toast("目标内容已删除");
  };

  const TYPE_LABEL: Record<string, string> = { post: "帖子", comment: "评论", user: "用户" };

  return (
    <div className="space-y-4">
      <h1 className="text-lg font-semibold tracking-tight">举报处理</h1>
      <div className="flex gap-2">
        {(["pending", "resolved", "dismissed"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={cn("btn-card px-3 py-1.5 text-sm", tab === t ? "border-brand bg-brandsoft text-brand" : "btn-secondary")}
          >
            {t === "pending" ? "待处理" : t === "resolved" ? "已处理" : "已忽略"}
          </button>
        ))}
      </div>

      {!reports ? (
        <Spinner />
      ) : reports.length === 0 ? (
        <Empty text="没有举报，天下太平" />
      ) : (
        <div className="space-y-3">
          {reports.map((r) => (
            <div key={r.id} className="card p-4">
              <div className="flex flex-wrap items-center gap-2 text-xs text-inksoft mb-1">
                <Tag color="#F0564A">{TYPE_LABEL[r.target_type]}举报</Tag>
                <span>举报人：{r.reporter ?? "未知"}</span>
                <span>{timeAgo(r.created_at)}</span>
              </div>
              <p className="text-sm">
                <b>原因：</b>{r.reason}
                {r.detail && <span className="text-inksoft">（{r.detail}）</span>}
              </p>
              {r.target_type === "post" && (
                <Link href={`/post/${r.target_id}`} className="text-xs text-branddeep font-semibold hover:underline mt-1 inline-block">
                  → 查看被举报的帖子
                </Link>
              )}
              {tab === "pending" && (
                <div className="flex flex-wrap gap-2 mt-2.5">
                  {r.target_type !== "user" && (
                    <button onClick={() => deleteTarget(r)} className="btn-card btn-danger !text-red px-2.5 py-1 text-xs">
                      删除目标内容
                    </button>
                  )}
                  <button onClick={() => handle(r, "resolved")} className="btn-card btn-secondary !text-green px-2.5 py-1 text-xs">
                    标记已处理
                  </button>
                  <button onClick={() => handle(r, "dismissed")} className="btn-card btn-secondary px-2.5 py-1 text-xs">
                    忽略
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
