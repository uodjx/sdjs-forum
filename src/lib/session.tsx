"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import type { Profile } from "./types";
import { supabase, supabaseConfigured } from "./supabase";

export interface User {
  id: string;
  email?: string;
}

interface SessionState {
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  configured: boolean;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
}

const SessionContext = createContext<SessionState>({
  user: null,
  profile: null,
  loading: true,
  configured: supabaseConfigured,
  refresh: async () => {},
  signOut: async () => {},
});

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(supabaseConfigured);

  const refresh = useCallback(async () => {
    if (!supabaseConfigured) {
      setLoading(false);
      return;
    }
    const { data: authData } = await supabase().auth.getUser();
    const u = authData?.user;
    if (u) {
      setUser({ id: u.id, email: u.email ?? undefined });
      const { data: p } = await supabase().from("profiles").select("*").eq("id", u.id).maybeSingle();
      let row = p as Profile | null;
      if (!row) {
        // 兜底自愈：若建库时 handle_new_user 触发器未生效，auth 用户没有资料行，
        // 这里按 RLS 允许的范围补建自己的 profile，避免登录后卡在无资料状态
        const meta = (u.user_metadata ?? {}) as Record<string, string>;
        const fallbackName = meta.username || (u.email ? u.email.split("@")[0] : "同学");
        for (let attempt = 0; attempt < 2 && !row; attempt++) {
          const name =
            attempt === 0 ? fallbackName : `${fallbackName}_${Math.random().toString(36).slice(2, 6)}`;
          const { data: created, error: upErr } = await supabase()
            .from("profiles")
            .upsert(
              { id: u.id, username: name, anonymous_name: meta.anonymous_name || "匿名同学" },
              { onConflict: "id", ignoreDuplicates: true }
            )
            .select("*")
            .maybeSingle();
          if (created) {
            row = created as Profile;
          } else if (upErr && !/duplicate|unique/i.test(upErr.message)) {
            break; // 权限等问题，重试无意义
          } else {
            const { data: again } = await supabase().from("profiles").select("*").eq("id", u.id).maybeSingle();
            row = (again as Profile) ?? null;
          }
        }
      }
      setProfile(row);
    } else {
      setUser(null);
      setProfile(null);
    }
    setLoading(false);
  }, []);

  const signOut = useCallback(async () => {
    await supabase().auth.signOut();
    setUser(null);
    setProfile(null);
  }, []);

  useEffect(() => {
    if (!supabaseConfigured) return;
    // 初始化会话 + 订阅认证状态变化（异步数据加载，非同步 setState）
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refresh();
    const { data } = supabase().auth.onAuthStateChange(() => {
      refresh();
    });
    return () => data.subscription.unsubscribe();
  }, [refresh]);

  const value = useMemo(
    () => ({ user, profile, loading, configured: supabaseConfigured, refresh, signOut }),
    [user, profile, loading, refresh, signOut]
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  return useContext(SessionContext);
}
