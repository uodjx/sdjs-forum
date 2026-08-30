"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { useSyncExternalStore, type ReactNode } from "react";
import {
  Award, BarChart3, FileText, Flag, LayoutGrid, Lock, LogIn, Megaphone, Moon, Sun, Users,
} from "lucide-react";
import { useSession } from "@/lib/session";
import { Empty, NotConfigured, Spinner } from "@/components/ui";
import { supabaseConfigured } from "@/lib/supabase";
import { cn } from "@/lib/utils";

const subscribeNoop = () => () => {};

const NAV = [
  { href: "/admin", label: "总览", icon: BarChart3, roles: ["admin", "moderator"] },
  { href: "/admin/posts", label: "帖子管理", icon: FileText, roles: ["admin", "moderator"] },
  { href: "/admin/reports", label: "举报处理", icon: Flag, roles: ["admin", "moderator"] },
  { href: "/admin/titles", label: "称号管理", icon: Award, roles: ["admin"] },
  { href: "/admin/users", label: "用户管理", icon: Users, roles: ["admin"] },
  { href: "/admin/boards", label: "板块管理", icon: LayoutGrid, roles: ["admin"] },
  { href: "/admin/topics", label: "话题发布", icon: Megaphone, roles: ["admin"] },
  { href: "/admin/words", label: "敏感词库", icon: Lock, roles: ["admin"] },
];

export default function AdminLayout({ children }: { children: ReactNode }) {
  const { user, profile, loading } = useSession();
  const pathname = usePathname();
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  // hydration-safe mounted 检测（服务端渲染为 false）
  const mounted = useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false
  );

  if (!supabaseConfigured) return <NotConfigured feature="管理后台" />;
  if (loading) return <Spinner />;
  if (!user || !profile)
    return (
      <div className="mx-auto max-w-lg py-10">
        <Empty icon={<LogIn size={20} strokeWidth={1.75} />} text="请先登录">
          <button onClick={() => router.push("/login")} className="btn btn-primary btn-sm">
            去登录
          </button>
        </Empty>
      </div>
    );
  if (profile.role !== "admin" && profile.role !== "moderator")
    return (
      <div className="mx-auto max-w-lg py-10">
        <Empty icon={<Lock size={20} strokeWidth={1.75} />} text="没有管理权限" hint="只有版主和管理员能进入后台" />
      </div>
    );

  const nav = NAV.filter((n) => n.roles.includes(profile.role));

  return (
    <div className="grid gap-5 md:grid-cols-[190px_minmax(0,1fr)]">
      <aside className="hidden md:block">
        <div className="card sticky top-[72px] overflow-hidden p-1.5">
          <p className="px-3 pb-1 pt-2 text-[11px] font-medium text-text2">管理后台</p>
          {nav.map((n) => {
            const Icon = n.icon;
            const active = pathname === n.href;
            return (
              <Link
                key={n.href}
                href={n.href}
                className={cn(
                  "flex items-center gap-2.5 rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors",
                  active ? "bg-brandsoft text-brand" : "text-text2 hover:bg-surface2 hover:text-text"
                )}
              >
                <Icon size={15} strokeWidth={1.8} />
                {n.label}
              </Link>
            );
          })}
          <div className="my-1.5 border-t border-bd" />
          <p className="px-3 py-1 text-[11px] text-text2">
            身份：{profile.role === "admin" ? "管理员" : "版主"} · 山东技师学院学生论坛
          </p>
          <button
            onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
            className="flex w-full items-center gap-2.5 rounded-md px-3 py-1.5 text-left text-[13px] text-text2 transition-colors hover:bg-surface2 hover:text-text"
          >
            {mounted && resolvedTheme === "dark" ? <Moon size={15} /> : <Sun size={15} />}
            切换深色模式
          </button>
        </div>
      </aside>
      <div className="min-w-0">
        <nav className="mb-3 flex gap-1.5 overflow-x-auto md:hidden">
          {nav.map((n) => {
            const Icon = n.icon;
            const active = pathname === n.href;
            return (
              <Link
                key={n.href}
                href={n.href}
                className={cn(
                  "btn h-auto shrink-0 py-1.5 text-xs",
                  active ? "border-brand bg-brandsoft text-brand" : "btn-secondary text-text2"
                )}
              >
                <Icon size={13} />
                {n.label}
              </Link>
            );
          })}
        </nav>
        {children}
      </div>
    </div>
  );
}
