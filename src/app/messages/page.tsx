"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Mail, SendHorizonal } from "lucide-react";
import type { Message, Profile } from "@/lib/types";
import { supabase, supabaseConfigured } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { Empty, NotConfigured, Avatar, Skeleton } from "@/components/ui";
import { toast } from "sonner";
import { cn, timeAgo } from "@/lib/utils";

export default function MessagesPage() {
  if (!supabaseConfigured) return <NotConfigured feature="私信" />;
  return (
    <Suspense fallback={<Skeleton className="mx-auto h-96 max-w-3xl rounded-[10px]" />}>
      <MessagesInner />
    </Suspense>
  );
}

interface Conversation {
  partnerId: string;
  partner: { username: string; avatar_url: string | null } | null;
  lastContent: string;
  lastAt: string;
  unread: number;
}

function MessagesInner() {
  const params = useSearchParams();
  const { user } = useSession();
  const [convs, setConvs] = useState<Conversation[] | null>(null);
  const [active, setActive] = useState<string | null>(params.get("to") ?? null);
  const [chat, setChat] = useState<Message[]>([]);
  const [partner, setPartner] = useState<Profile | null>(null);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const loadConvs = useCallback(async () => {
    if (!user) return;
    const { data } = await supabase()
      .from("messages")
      .select("*")
      .or(`sender_id.eq.${user.id},receiver_id.eq.${user.id}`)
      .order("created_at", { ascending: false })
      .limit(500);
    const msgs = (data ?? []) as Message[];
    const map = new Map<string, Conversation>();
    for (const m of msgs) {
      const partnerId = m.sender_id === user.id ? m.receiver_id : m.sender_id;
      if (!map.has(partnerId)) {
        map.set(partnerId, { partnerId, partner: null, lastContent: m.content, lastAt: m.created_at, unread: 0 });
      }
      const c = map.get(partnerId)!;
      if (m.receiver_id === user.id && !m.is_read) c.unread += 1;
    }
    const list = [...map.values()];
    if (list.length > 0) {
      const { data: profiles } = await supabase()
        .from("profiles")
        .select("id, username, avatar_url")
        .in("id", list.map((c) => c.partnerId));
      for (const p of (profiles ?? []) as { id: string; username: string; avatar_url: string | null }[]) {
        const c = map.get(p.id);
        if (c) c.partner = { username: p.username, avatar_url: p.avatar_url };
      }
    }
    setConvs(list.sort((a, b) => b.lastAt.localeCompare(a.lastAt)));
  }, [user]);

  const loadChat = useCallback(
    async (partnerId: string, silent = false) => {
      if (!user) return;
      if (!silent) setChat([]);
      const { data } = await supabase()
        .from("messages")
        .select("*")
        .or(
          `and(sender_id.eq.${user.id},receiver_id.eq.${partnerId}),and(sender_id.eq.${partnerId},receiver_id.eq.${user.id})`
        )
        .order("created_at", { ascending: true })
        .limit(200);
      setChat((data ?? []) as Message[]);
      await supabase()
        .from("messages")
        .update({ is_read: true })
        .match({ receiver_id: user.id, sender_id: partnerId, is_read: false });
      const { data: p } = await supabase().from("profiles").select("*").eq("id", partnerId).maybeSingle();
      setPartner((p as Profile) ?? null);
      setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: "smooth" }), 100);
    },
    [user]
  );

  useEffect(() => {
    if (!user) return;
    // 初始加载会话列表（异步数据加载，非同步 setState）
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadConvs();
  }, [user, loadConvs]);

  useEffect(() => {
    if (!active) return;
    // 切换会话时加载聊天记录（异步数据加载）
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadChat(active);
  }, [active, loadChat]);

  // 轻量轮询保持最新（异步刷新，非同步 setState）
  useEffect(() => {
    if (!user) return;
    const t = setInterval(() => {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      loadConvs();
      if (active) loadChat(active, true);
    }, 8000);
    return () => clearInterval(t);
  }, [user, active, loadConvs, loadChat]);

  const send = async () => {
    if (!user || !active || !text.trim()) return;
    setSending(true);
    try {
      const { error } = await supabase().from("messages").insert({
        sender_id: user.id,
        receiver_id: active,
        content: text.trim(),
      });
      if (error) {
        if (error.message.includes("row-level security") || error.message.includes("violates"))
          throw new Error("发送失败：对方可能已将你拉黑");
        throw error;
      }
      setText("");
      await loadChat(active, true);
      await loadConvs();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "发送失败");
    } finally {
      setSending(false);
    }
  };

  if (!user)
    return (
      <div className="mx-auto max-w-lg py-10">
        <Empty icon={<Mail size={20} strokeWidth={1.75} />} text="登录后使用私信">
          <Link href="/login" className="btn btn-primary btn-sm">
            去登录
          </Link>
        </Empty>
      </div>
    );
  if (!convs) return <Skeleton className="h-96 max-w-3xl rounded-[10px]" />;

  return (
    <div className="mx-auto grid min-h-[60vh] max-w-3xl gap-4 md:grid-cols-[240px_minmax(0,1fr)]">
      {/* 会话列表 */}
      <aside className={cn("card overflow-hidden p-1.5", active && "hidden md:block")}>
        <p className="px-2.5 py-2 text-xs font-medium text-text2">私信会话</p>
        {convs.length === 0 ? (
          <p className="px-2 py-6 text-center text-xs text-text2">
            还没有会话。去别人的主页点「私信」开始聊天
          </p>
        ) : (
          convs.map((c) => (
            <button
              key={c.partnerId}
              onClick={() => setActive(c.partnerId)}
              className={cn(
                "flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left transition-colors hover:bg-surface2",
                active === c.partnerId && "bg-surface2"
              )}
            >
              <Avatar name={c.partner?.username ?? "?"} url={c.partner?.avatar_url} size={34} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-medium">{c.partner?.username ?? "用户"}</span>
                <span className="block truncate text-xs text-text2">{c.lastContent}</span>
              </span>
              {c.unread > 0 && (
                <span className="tnum flex h-4.5 min-w-[18px] items-center justify-center rounded-full bg-brand px-1 text-[10px] font-semibold text-white">
                  {c.unread}
                </span>
              )}
            </button>
          ))
        )}
      </aside>

      {/* 聊天窗口 */}
      <section className={cn("card flex flex-col overflow-hidden", !active && "hidden md:flex")}>
        {active && partner ? (
          <>
            <header className="flex items-center gap-2 border-b border-bd p-3">
              <button onClick={() => setActive(null)} className="btn btn-ghost h-7 w-7 !p-0 md:hidden" aria-label="返回会话列表">
                <ArrowLeft size={15} />
              </button>
              <Avatar name={partner.username} url={partner.avatar_url} size={28} />
              <Link href={`/u/${partner.id}`} className="text-[13px] font-medium transition-colors hover:text-brand">
                {partner.username}
              </Link>
            </header>
            <div className="max-h-[55vh] flex-1 space-y-2 overflow-y-auto p-3.5">
              {chat.length === 0 && <p className="py-8 text-center text-xs text-text2">打个招呼吧</p>}
              {chat.map((m) => (
                <div key={m.id} className={cn("flex", m.sender_id === user.id ? "justify-end" : "justify-start")}>
                  <div
                    className={cn(
                      "max-w-[75%] rounded-xl px-3 py-1.5 text-[13px]",
                      m.sender_id === user.id ? "bg-brand text-white" : "border border-bd bg-surface2"
                    )}
                  >
                    <p className="whitespace-pre-line break-words">{m.content}</p>
                    <p className={cn("tnum mt-0.5 text-[10px]", m.sender_id === user.id ? "text-white/70" : "text-text2")}>
                      {timeAgo(m.created_at)}
                    </p>
                  </div>
                </div>
              ))}
              <div ref={chatEndRef} />
            </div>
            <div className="flex gap-2 border-t border-bd p-3">
              <input
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && send()}
                placeholder="输入消息…"
                className="input-base flex-1 px-3 py-2 text-[13px]"
                maxLength={1000}
              />
              <button onClick={send} disabled={sending} className="btn btn-primary btn-sm">
                <SendHorizonal size={13} />
                {sending ? "…" : "发送"}
              </button>
            </div>
          </>
        ) : (
          <div className="flex flex-1 items-center justify-center p-8">
            <Empty text="选择一个会话开始聊天" />
          </div>
        )}
      </section>
    </div>
  );
}
