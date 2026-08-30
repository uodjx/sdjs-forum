"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Award, BarChart3, Hash, Inbox, Lock, Trash2 } from "lucide-react";
import type { Board, Draft } from "@/lib/types";
import { supabase, supabaseConfigured } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { fetchUserTitles } from "@/lib/queries";
import { useQuery } from "@tanstack/react-query";
import { Spinner, NotConfigured, Empty } from "@/components/ui";
import { MediaUploader } from "@/components/media-uploader";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

export default function NewPostPage() {
  if (!supabaseConfigured) return <NotConfigured feature="发帖" />;
  return (
    <Suspense fallback={<Spinner />}>
      <NewPostInner />
    </Suspense>
  );
}

interface PollDraft {
  question: string;
  options: string[];
}

function NewPostInner() {
  const router = useRouter();
  const params = useSearchParams();
  const { user, profile, loading: sessionLoading } = useSession();

  const [boards, setBoards] = useState<Board[]>([]);
  const [boardId, setBoardId] = useState(params.get("board") ?? "");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [images, setImages] = useState<string[]>([]);
  const [anon, setAnon] = useState(false);
  const [poll, setPoll] = useState<PollDraft | null>(null);
  const [lf, setLf] = useState({ type: "lost", item_name: "", location: "", happen_time: "", contact_info: "" });
  const [mp, setMp] = useState({ price: "", condition: "" });
  const [submitting, setSubmitting] = useState(false);
  const [draftRestored, setDraftRestored] = useState(false);
  const [showTitle, setShowTitle] = useState("");

  const board = boards.find((b) => b.id === boardId) ?? null;
  const topicId = params.get("topic");
  const isTreehole = board?.type === "treehole";
  const isLostFound = board?.type === "lost_found";
  const isMarket = board?.type === "marketplace";
  // 树洞强制匿名：effectiveAnon 直接派生，无需 effect
  const effectiveAnon = isTreehole || anon;

  useEffect(() => {
    supabase()
      .from("boards")
      .select("*")
      .order("sort_order")
      .then(({ data }) => setBoards((data as Board[]) ?? []));
  }, []);

  // 我的称号（发帖时可选展示一枚）
  const { data: myTitles } = useQuery({
    queryKey: ["myTitles", user?.id],
    queryFn: () => fetchUserTitles(user!.id),
    enabled: Boolean(user),
    select: (rows) => rows.map((r) => ({ id: r.title_id, name: r.titles?.name ?? "", color: r.titles?.color ?? "#4F46E5" })),
  });

  // 载入该板块草稿
  useEffect(() => {
    if (!user || !boardId || draftRestored) return;
    supabase()
      .from("drafts")
      .select("*")
      .eq("user_id", user.id)
      .eq("board_id", boardId)
      .maybeSingle()
      .then(({ data }) => {
        if (data) {
          const d = data as Draft;
          setTitle(d.title ?? "");
          setContent(d.content ?? "");
          setImages(d.images ?? []);
          setAnon(d.is_anonymous);
          if (d.poll_question || (d.poll_options ?? []).length > 0) {
            setPoll({ question: d.poll_question ?? "", options: d.poll_options ?? ["", ""] });
          }
          if (d.extra && typeof d.extra === "object") {
            const ex = d.extra as Record<string, unknown>;
            if (ex.lf) setLf(ex.lf as typeof lf);
            if (ex.mp) setMp(ex.mp as typeof mp);
          }
          setDraftRestored(true);
          toast("已恢复上次未发完的草稿");
        }
      });
  }, [user, boardId, draftRestored]);

  // 草稿自动保存（防抖）
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveDraft = useCallback(() => {
    if (!user || !boardId) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(async () => {
      if (!title && !content && images.length === 0) return;
      await supabase().from("drafts").upsert(
        {
          user_id: user.id,
          board_id: boardId,
          title,
          content,
          images,
          is_anonymous: effectiveAnon,
          poll_question: poll?.question ?? "",
          poll_options: poll?.options ?? [],
          extra: { lf, mp },
        },
        { onConflict: "user_id,board_id" }
      );
    }, 1200);
  }, [user, boardId, title, content, images, poll, effectiveAnon, lf, mp]);

  useEffect(() => {
    saveDraft();
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, [saveDraft]);

  const clearDraft = async () => {
    if (user && boardId)
      await supabase().from("drafts").delete().match({ user_id: user.id, board_id: boardId });
  };

  const submit = async () => {
    if (!user || !profile) {
      router.push("/login");
      return;
    }
    if (!boardId) {
      toast.error("先选一个板块");
      return;
    }
    if (!title.trim()) {
      toast.error("标题不能为空");
      return;
    }
    if (isLostFound && (!lf.item_name || !lf.location || !lf.contact_info)) {
      toast.error("失物招领需要填写物品、地点和联系方式");
      return;
    }
    if (isMarket && (mp.price === "" || Number(mp.price) < 0)) {
      toast.error("请填写有效的价格");
      return;
    }

    setSubmitting(true);
    try {
      const { data, error } = await supabase()
        .from("posts")
        .insert({
          board_id: boardId,
          user_id: user.id,
          title: title.trim(),
          content: content.trim(),
          images,
          is_anonymous: effectiveAnon,
          topic_id: topicId,
          title_id: showTitle || null,
        })
        .select("id,status")
        .single();
      if (error) {
        if (error.message.includes("row-level security")) throw new Error("账号状态异常，无法发帖");
        throw error;
      }
      const postId = data.id as string;

      if (data.status === "deleted") {
        toast.error("内容包含违规词汇，已被自动拦截");
        router.push("/");
        return;
      }
      if (data.status === "pending") {
        toast("内容包含敏感词，已转交人工审核");
        await clearDraft();
        router.push("/");
        return;
      }

      if (poll && poll.question.trim()) {
        const opts = poll.options.map((o) => o.trim()).filter(Boolean);
        if (opts.length >= 2) {
          const { data: pollRow, error: pollErr } = await supabase()
            .from("polls")
            .insert({ post_id: postId, question: poll.question.trim() })
            .select("id")
            .single();
          if (pollErr) throw pollErr;
          await supabase().from("poll_options").insert(
            opts.map((text, i) => ({ poll_id: pollRow.id, option_text: text, sort_order: i }))
          );
        }
      }
      if (isLostFound) {
        await supabase().from("lost_found_items").insert({
          post_id: postId,
          item_name: lf.item_name,
          location: lf.location,
          happen_time: lf.happen_time || null,
          contact_info: lf.contact_info,
          type: lf.type,
        });
      }
      if (isMarket) {
        await supabase().from("marketplace_items").insert({
          post_id: postId,
          price: Number(mp.price),
          condition: mp.condition || null,
        });
      }

      await clearDraft();
      toast.success("发布成功！");
      router.push(`/post/${postId}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "发布失败");
    } finally {
      setSubmitting(false);
    }
  };

  if (sessionLoading) return <Spinner />;
  if (!user)
    return (
      <div className="mx-auto max-w-lg py-10">
        <Empty icon={<Lock size={20} strokeWidth={1.75} />} text="登录后才能发帖" hint="注册只要一个用户名">
          <Link href="/login" className="btn btn-primary btn-sm">
            去登录
          </Link>
        </Empty>
      </div>
    );

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-lg font-semibold tracking-tight">
        {topicId ? "参与话题挑战" : "发布新帖"}
      </h1>

      <div className="card p-4">
        <p className="mb-2 text-[13px] font-medium">板块</p>
        <div className="flex flex-wrap gap-1.5">
          {boards.map((b) => (
            <button
              key={b.id}
              onClick={() => setBoardId(b.id)}
              className={cn(
                "btn h-auto py-1.5 text-[13px]",
                boardId === b.id ? "border-brand bg-brandsoft text-brand" : "btn-secondary text-text2"
              )}
            >
              {b.icon} {b.name}
            </button>
          ))}
        </div>
        {board && (
          <p className="mt-2 text-xs text-text2">
            {board.description}
            {board.type === "treehole" && " · 本板块强制匿名"}
          </p>
        )}
        {topicId && (
          <p className="mt-2 inline-flex items-center gap-1 text-xs text-brand">
            <Hash size={12} /> 将关联到本周话题
          </p>
        )}
      </div>

      <div className="card space-y-4 p-4">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="标题（一句话说清）"
          className="input-base w-full px-3 py-2.5 text-[15px] font-medium"
          maxLength={80}
        />
        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="正文…（树洞里可以说说今天的心情）"
          className="input-base min-h-40 w-full resize-y px-3 py-2.5"
        />
        <MediaUploader value={images} onChange={setImages} />

        {isLostFound && (
          <div className="space-y-2.5 rounded-lg border p-3" style={{ borderColor: "color-mix(in srgb, var(--green) 40%, var(--border))" }}>
            <p className="text-[13px] font-medium">物品信息</p>
            <div className="flex gap-1.5">
              <button
                onClick={() => setLf({ ...lf, type: "lost" })}
                className={cn("btn h-auto py-1 text-xs", lf.type === "lost" ? "border-green bg-green text-white" : "btn-secondary text-text2")}
              >
                我丢了东西
              </button>
              <button
                onClick={() => setLf({ ...lf, type: "found" })}
                className={cn("btn h-auto py-1 text-xs", lf.type === "found" ? "border-green bg-green text-white" : "btn-secondary text-text2")}
              >
                我捡到东西
              </button>
            </div>
            <input value={lf.item_name} onChange={(e) => setLf({ ...lf, item_name: e.target.value })} placeholder="物品名称，如：黑色学生卡" className="input-base w-full px-3 py-2 text-[13px]" />
            <input value={lf.location} onChange={(e) => setLf({ ...lf, location: e.target.value })} placeholder="丢失/捡到的地点，如：一食堂二楼" className="input-base w-full px-3 py-2 text-[13px]" />
            <input value={lf.happen_time} onChange={(e) => setLf({ ...lf, happen_time: e.target.value })} placeholder="大概时间，如：今天中午 12 点" className="input-base w-full px-3 py-2 text-[13px]" />
            <input value={lf.contact_info} onChange={(e) => setLf({ ...lf, contact_info: e.target.value })} placeholder="联系方式，如：微信 / QQ 号" className="input-base w-full px-3 py-2 text-[13px]" />
          </div>
        )}

        {isMarket && (
          <div className="space-y-2.5 rounded-lg border p-3" style={{ borderColor: "color-mix(in srgb, var(--brand) 35%, var(--border))" }}>
            <p className="text-[13px] font-medium">商品信息</p>
            <div className="flex gap-2">
              <input
                value={mp.price}
                onChange={(e) => setMp({ ...mp, price: e.target.value })}
                type="number"
                min="0"
                step="0.01"
                placeholder="价格 ¥"
                className="input-base tnum w-32 px-3 py-2 text-[13px]"
              />
              <input value={mp.condition} onChange={(e) => setMp({ ...mp, condition: e.target.value })} placeholder="成色，如：99 新 / 轻微使用痕迹" className="input-base flex-1 px-3 py-2 text-[13px]" />
            </div>
          </div>
        )}

        {poll === null ? (
          <button onClick={() => setPoll({ question: "", options: ["", ""] })} className="btn btn-secondary btn-sm">
            <BarChart3 size={14} /> 添加投票
          </button>
        ) : (
          <div className="space-y-2.5 rounded-lg border p-3" style={{ borderColor: "color-mix(in srgb, var(--brand) 35%, var(--border))" }}>
            <div className="flex items-center justify-between">
              <p className="flex items-center gap-1.5 text-[13px] font-medium">
                <BarChart3 size={14} className="text-brand" /> 投票
              </p>
              <button onClick={() => setPoll(null)} className="text-xs font-medium text-text2 transition-colors hover:text-red">
                移除投票
              </button>
            </div>
            <input
              value={poll.question}
              onChange={(e) => setPoll({ ...poll, question: e.target.value })}
              placeholder="投票问题，如：这次期中考试难不难"
              className="input-base w-full px-3 py-2 text-[13px]"
            />
            {poll.options.map((o, i) => (
              <div key={i} className="flex gap-2">
                <input
                  value={o}
                  onChange={(e) => {
                    const opts = [...poll.options];
                    opts[i] = e.target.value;
                    setPoll({ ...poll, options: opts });
                  }}
                  placeholder={`选项 ${i + 1}`}
                  className="input-base flex-1 px-3 py-2 text-[13px]"
                />
                {poll.options.length > 2 && (
                  <button
                    onClick={() => setPoll({ ...poll, options: poll.options.filter((_, j) => j !== i) })}
                    className="px-1 font-medium text-text2 transition-colors hover:text-red"
                    aria-label="删除选项"
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            ))}
            {poll.options.length < 6 && (
              <button onClick={() => setPoll({ ...poll, options: [...poll.options, ""] })} className="text-xs font-medium text-brand hover:underline">
                + 加一个选项（最多 6 个）
              </button>
            )}
          </div>
        )}

        {(myTitles ?? []).length > 0 && (
          <label className="flex items-center gap-1.5 text-[13px] text-text2">
            <Award size={13} className="text-amber" />
            展示称号
            <select
              value={showTitle}
              onChange={(e) => setShowTitle(e.target.value)}
              className="input-base px-2 py-1 text-xs"
            >
              <option value="">不展示</option>
              {myTitles!.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
        )}

        <label className={cn("flex items-center gap-2 text-[13px]", isTreehole ? "text-text2" : "cursor-pointer")}>
          <input
            type="checkbox"
            checked={effectiveAnon}
            disabled={isTreehole}
            onChange={(e) => setAnon(e.target.checked)}
            className="accent-[var(--brand)]"
          />
          {isTreehole ? "本板块强制匿名，大家只会看到你的匿名昵称" : "匿名发布（显示匿名昵称）"}
        </label>

        <div className="flex items-center gap-3 border-t border-bd pt-3">
          <button onClick={submit} disabled={submitting} className="btn btn-primary">
            {submitting ? "发布中…" : "发布"}
          </button>
          <button
            onClick={async () => {
              await clearDraft();
              setTitle("");
              setContent("");
              setImages([]);
              setPoll(null);
              toast("已清空草稿");
            }}
            className="btn btn-ghost btn-sm text-text2"
          >
            清空草稿
          </button>
          <span className="ml-auto inline-flex items-center gap-1 text-[11px] text-text2">
            <Inbox size={11} /> 草稿自动保存
          </span>
        </div>
      </div>
    </div>
  );
}
