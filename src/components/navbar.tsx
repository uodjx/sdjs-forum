"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import Link from "next/link";
import { Bell, Compass, Home, LogOut, Mail, Moon, Plus, Search, Shield, Sun, User, UserCircle } from "lucide-react";
import { useSession } from "@/lib/session";
import { Avatar, LevelChip } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";

function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  // hydration-safe mounted 检测：服务端渲染返回 false，客户端首帧为 true
  const mounted = useSyncExternalStore(subscribeNoop, () => true, () => false);
  return (
    <button
      onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
      className="btn btn-ghost h-9 w-9 !p-0"
      aria-label="切换深色模式"
    >
      {mounted && resolvedTheme === "dark" ? <Moon size={17} /> : <Sun size={17} />}
    </button>
  );
}

const subscribeNoop = () => () => {};

export function Navbar() {
  const { user, profile, signOut } = useSession();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const menuRef = useRef<HTMLDivElement>(null);

  // 未读通知红点（轮询）
  useEffect(() => {
    if (!user) return;
    let alive = true;
    const fetchUnread = async () => {
      const { count } = await supabase()
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id)
        .eq("is_read", false);
      if (alive) setUnread(count ?? 0);
    };
    fetchUnread();
    const t = setInterval(fetchUnread, 30000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [user]);

  // 点击菜单外部关闭
  useEffect(() => {
    if (!menuOpen) return;
    const onClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [menuOpen]);

  const onSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (q.trim()) router.push(`/search?q=${encodeURIComponent(q.trim())}`);
  };

  const goto = (href: string) => {
    setMenuOpen(false);
    router.push(href);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-bd bg-surface">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-3 px-4 sm:px-6">
        <button onClick={() => router.push("/")} className="flex shrink-0 items-center gap-2" aria-label="回到首页">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon.svg" alt="" className="h-6 w-6 rounded-md" />
          <span className="text-[15px] font-semibold tracking-tight">
            山东技师学院学生论坛
          </span>
        </button>

        <form onSubmit={onSearch} className="relative ml-2 hidden max-w-sm flex-1 sm:block">
          <Search size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-text2" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="搜索帖子、问题…"
            className="input-base h-8.5 w-full pl-8 pr-3 text-[13px]"
            aria-label="搜索"
          />
        </form>

        <div className="ml-auto flex items-center gap-1">
          <button
            onClick={() => router.push("/search")}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-text2 transition-colors hover:bg-surface2 hover:text-text sm:hidden"
            aria-label="搜索"
          >
            <Search size={17} />
          </button>
          <ThemeToggle />

          {user && profile ? (
            <>
              <button
                onClick={() => goto("/notifications")}
                className="btn btn-ghost relative h-9 w-9 !p-0"
                aria-label={`通知中心${unread > 0 ? `，${unread} 条未读` : ""}`}
              >
                <Bell size={17} />
                {unread > 0 && (
                  <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red px-1 text-[10px] font-semibold text-white tnum">
                    {unread > 99 ? "99+" : unread}
                  </span>
                )}
              </button>
              <div className="relative" ref={menuRef}>
                <button
                  onClick={() => setMenuOpen((v) => !v)}
                  className="flex items-center gap-2 rounded-lg border border-transparent py-1 pl-1 pr-2 transition-colors hover:bg-surface2"
                  aria-haspopup="menu"
                  aria-expanded={menuOpen}
                >
                  <Avatar name={profile.username} url={profile.avatar_url} size={26} />
                  <span className="hidden max-w-28 truncate text-[13px] font-medium sm:inline">
                    {profile.username}
                  </span>
                </button>
                {menuOpen && (
                  <div className="card animate-fade absolute right-0 z-50 mt-1.5 w-52 overflow-hidden p-1 shadow-lg" role="menu">
                    <div className="border-b border-bd px-3 py-2.5">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-semibold">{profile.username}</span>
                        <LevelChip level={profile.level} size="xs" />
                      </div>
                      <p className="tnum mt-0.5 text-xs text-text2">积分 {profile.points}</p>
                    </div>
                    <MenuItem icon={<UserCircle size={15} />} label="我的主页" onClick={() => goto("/profile")} />
                    <MenuItem icon={<Mail size={15} />} label="私信" onClick={() => goto("/messages")} />
                    {(profile.role === "admin" || profile.role === "moderator") && (
                      <MenuItem icon={<Shield size={15} />} label="管理后台" onClick={() => goto("/admin")} />
                    )}
                    <button
                      className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-[13px] text-red transition-colors hover:bg-surface2"
                      onClick={async () => {
                        setMenuOpen(false);
                        await signOut();
                        router.push("/login");
                      }}
                      role="menuitem"
                    >
                      <LogOut size={15} />
                      退出登录
                    </button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="flex items-center gap-2">
              <Link href="/login" className="btn btn-secondary btn-sm">
                登录
              </Link>
              <Link href="/register" className="btn btn-primary btn-sm">
                注册
              </Link>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

function MenuItem({ icon, label, onClick }: { icon: React.ReactNode; label: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-[13px] transition-colors hover:bg-surface2"
      role="menuitem"
    >
      {icon}
      {label}
    </button>
  );
}

export function MobileTabbar() {
  const pathname = usePathname();
  const { user } = useSession();
  const tabs = [
    { href: "/", icon: Home, label: "首页" },
    { href: "/boards", icon: Compass, label: "板块" },
    { href: "/new", icon: Plus, label: "发帖", primary: true },
    { href: "/messages", icon: Mail, label: "私信" },
    { href: user ? "/profile" : "/login", icon: User, label: "我的" },
  ];
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-bd bg-surface md:hidden">
      <div className="grid grid-cols-5">
        {tabs.map((t) => (
          <TabLink key={t.label} {...t} pathname={pathname} />
        ))}
      </div>
    </nav>
  );
}

function TabLink({
  href,
  icon: Icon,
  label,
  primary,
  pathname,
}: {
  href: string;
  icon: React.ComponentType<{ size?: number; strokeWidth?: number }>;
  label: string;
  primary?: boolean;
  pathname: string;
}) {
  const active = pathname === href;
  return (
    <Link
      href={href}
      className={cn("flex flex-col items-center justify-center gap-0.5 py-2", primary && "-mt-5")}
      aria-current={active ? "page" : undefined}
    >
      <span
        className={cn(
          "flex h-7 w-7 items-center justify-center rounded-full",
          primary && "h-11 w-11 border border-transparent bg-brand text-white shadow-sm"
        )}
      >
        <Icon size={primary ? 22 : 19} strokeWidth={active && !primary ? 2.2 : 1.8} />
      </span>
      <span className={cn("text-[10px]", active && !primary ? "font-medium text-brand" : "text-text2")}>
        {label}
      </span>
    </Link>
  );
}
