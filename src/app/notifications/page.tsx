"use client";

import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AtSign, Bell, CheckCheck, Info, Mail, MessageSquare, Repeat2 } from "lucide-react";
import type { Notification } from "@/lib/types";
import { supabase, supabaseConfigured } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { Empty, NotConfigured, Skeleton } from "@/components/ui";
import { toast } from "sonner";
import { cn, timeAgo } from "@/lib/utils";

const NOTIF_META: Record<string, { icon: React.ReactNode; label: string }> = {
  reply: { icon: <MessageSquare size={13} />, label: "回复" },
  reaction: { icon: <Repeat2 size={13} />, label: "反应" },
  mention: { icon: <AtSign size={13} />, label: "提到你" },
  message: { icon: <Mail size={13} />, label: "私信" },
  favorite: { icon: <Bell size={13} />, label: "收藏" },
  system: { icon: <Info size={13} />, label: "系统" },
};

export default function NotificationsPage() {
  const { user } = useSession();
  const qc = useQueryClient();

  const { data: items, isLoading } = useQuery({
    queryKey: ["notifications", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase()
        .from("notifications")
        .select("*, from:profiles!notifications_from_user_id_fkey(username, anonymous_name, avatar_url)")
        .eq("user_id", user!.id)
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      return (data as unknown as Notification[]) ?? [];
    },
    enabled: Boolean(user) && supabaseConfigured,
    refetchInterval: 30000,
  });

  const markAllRead = async () => {
    if (!user) return;
    await supabase().from("notifications").update({ is_read: true }).eq("user_id", user.id).eq("is_read", false);
    qc.invalidateQueries({ queryKey: ["notifications", user.id] });
    toast.success("已全部标为已读");
  };

  if (!supabaseConfigured) return <NotConfigured feature="通知中心" />;
  if (!user)
    return (
      <div className="mx-auto max-w-lg py-10">
        <Empty icon={<Bell size={20} strokeWidth={1.75} />} text="登录后查看通知">
          <Link href="/login" className="btn btn-primary btn-sm">
            去登录
          </Link>
        </Empty>
      </div>
    );

  return (
    <div className="mx-auto max-w-lg space-y-3">
      <div className="flex items-center justify-between">
        <h1 className="flex items-center gap-2 text-lg font-semibold tracking-tight">
          <Bell size={18} className="text-brand" /> 通知中心
        </h1>
        {items?.some((n) => !n.is_read) && (
          <button onClick={markAllRead} className="btn btn-secondary btn-sm">
            <CheckCheck size={13} /> 全部已读
          </button>
        )}
      </div>

      {isLoading ? (
        <div className="space-y-2.5">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-[64px] w-full rounded-[10px]" />
          ))}
        </div>
      ) : !items || items.length === 0 ? (
        <Empty icon={<Bell size={20} strokeWidth={1.75} />} text="暂时没有通知" hint="被回复、被反应、被@都会在这里提醒你" />
      ) : (
        <div className="space-y-2.5">
          {items.map((n) => {
            const meta = NOTIF_META[n.type] ?? NOTIF_META.system;
            const inner = (
              <div className={cn("card card-hover flex items-start gap-3 p-3.5", !n.is_read && "border-brand/40 bg-brandsoft/40")}>
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-surface2 text-text2">
                  {meta.icon}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] leading-5">{n.content}</p>
                  <p className="tnum mt-1 text-[11px] text-text2">{timeAgo(n.created_at)}</p>
                </div>
                {!n.is_read && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand" />}
              </div>
            );
            return n.link ? (
              <Link
                key={n.id}
                href={n.link}
                onClick={() => supabase().from("notifications").update({ is_read: true }).eq("id", n.id)}
              >
                {inner}
              </Link>
            ) : (
              <div key={n.id}>{inner}</div>
            );
          })}
        </div>
      )}
    </div>
  );
}
