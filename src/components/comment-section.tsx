"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Award, Flag, MessageSquare, Play, SendHorizonal } from "lucide-react";
import type { CommentNode } from "@/lib/queries";
import { fetchComments, fetchReactionStats, fetchUserTitles } from "@/lib/queries";
import type { ReactionCounts, ReactionType } from "@/lib/types";
import { emptyCounts, cn } from "@/lib/utils";
import { ReactionBar } from "@/components/reaction-bar";
import { Avatar, LevelChip, Skeleton, TitleTag } from "@/components/ui";
import { MediaUploader, isVideoUrl, isGifUrl } from "@/components/media-uploader";
import { VideoPlayer } from "@/components/video-player";
import { LazyImg } from "@/components/post-card";
import { displayName, timeAgo } from "@/lib/utils";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { toast } from "sonner";

const ReportDialog = dynamic(() => import("@/components/report-dialog").then((m) => m.ReportDialog), { ssr: false });

interface InputState {
  parentCommentId: string | null;
  replyToUserId: string | null;
  replyToName: string;
}

export function CommentSection({ postId, blockedIds = [] }: { postId: string; blockedIds?: string[] }) {
  const filterBlockedTree = (list: CommentNode[]): CommentNode[] =>
    blockedIds.length === 0
      ? list
      : list
          .filter((n) => !blockedIds.includes(n.user_id))
          .map((n) => ({ ...n, children: filterBlockedTree(n.children) }));
  const { user } = useSession();
  const qc = useQueryClient();
  const [content, setContent] = useState("");
  const [images, setImages] = useState<string[]>([]);
  const [anon, setAnon] = useState(false);
  const [showTitle, setShowTitle] = useState<string>("");
  const [replyTo, setReplyTo] = useState<InputState | null>(null);
  const [busy, setBusy] = useState(false);
  const [reportId, setReportId] = useState<string | null>(null);

  const treeQuery = useQuery({
    queryKey: ["comments", postId, user?.id ?? "anon"],
    queryFn: async () => {
      const tree = filterBlockedTree(await fetchComments(postId));
      const ids: string[] = [];
      const walk = (list: CommentNode[]) => {
        for (const n of list) {
          ids.push(n.id);
          walk(n.children);
        }
      };
      walk(tree);
      const stats = await fetchReactionStats("comment", ids, user?.id ?? null);
      return { tree, counts: stats.byId, mine: stats.mine };
    },
  });

  // 我的称号（发评论时可选展示一枚）
  const { data: myTitles } = useQuery({
    queryKey: ["myTitles", user?.id],
    queryFn: () => fetchUserTitles(user!.id),
    enabled: Boolean(user),
    select: (rows) => rows.map((r) => ({ id: r.title_id, name: r.titles?.name ?? "", color: r.titles?.color ?? "#4F46E5" })),
  });

  const reload = () => qc.invalidateQueries({ queryKey: ["comments", postId] });

  const nodes = treeQuery.data?.tree ?? null;
  const counts = treeQuery.data?.counts ?? {};
  const mine = treeQuery.data?.mine ?? {};

  const total = (() => {
    let n = 0;
    const walk = (list: CommentNode[]) => {
      for (const x of list) {
        n += 1;
        walk(x.children);
      }
    };
    if (nodes) walk(nodes);
    return n;
  })();

  const submit = async () => {
    if (!user) {
      toast.error("请先登录");
      return;
    }
    const text = content.trim();
    if (!text && images.length === 0) {
      toast.error("说点什么或加个附件吧");
      return;
    }
    if (text.length > 2000) {
      toast.error("评论最长 2000 字");
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase().from("comments").insert({
        post_id: postId,
        user_id: user.id,
        content: text || " ",
        images,
        is_anonymous: anon,
        parent_comment_id: replyTo?.parentCommentId ?? null,
        reply_to_user_id: replyTo?.replyToUserId ?? null,
        title_id: showTitle || null,
      });
      if (error) {
        if (error.message.includes("row-level security")) throw new Error("账号被封禁或未登录，无法评论");
        throw error;
      }
      setContent("");
      setImages([]);
      setReplyTo(null);
      toast.success("评论发布成功");
      reload();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "评论失败");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card p-4 sm:p-5">
      <h3 className="mb-4 flex items-center gap-1.5 text-sm font-semibold">
        <MessageSquare size={15} className="text-text2" />
        评论 <span className="tnum text-text2">({total})</span>
      </h3>

      <div className="mb-5">
        {replyTo && (
          <div className="mb-2 flex items-center justify-between rounded-md bg-surface2 px-3 py-1.5 text-xs">
            <span>
              回复 <b className="font-medium">@{replyTo.replyToName}</b>
            </span>
            <button onClick={() => setReplyTo(null)} className="font-medium text-text2 transition-colors hover:text-red">
              取消
            </button>
          </div>
        )}
        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder={user ? "友善发言，支持图片 / GIF / 视频，输入 @用户名 可以提醒 TA…" : "登录后才能评论"}
          disabled={!user}
          className="input-base h-20 w-full resize-none px-3 py-2 text-[13px] disabled:opacity-60"
        />
        {user && (
          <div className="mt-2">
            <MediaUploader value={images} onChange={setImages} maxVideos={1} />
          </div>
        )}
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <label className="flex cursor-pointer items-center gap-1.5 text-xs text-text2">
            <input type="checkbox" checked={anon} onChange={(e) => setAnon(e.target.checked)} className="accent-[var(--brand)]" />
            匿名评论
          </label>
          {/* 展示称号选择器：仅当持有称号时出现，单选一枚或不展示 */}
          {(myTitles ?? []).length > 0 && (
            <label className="flex items-center gap-1.5 text-xs text-text2">
              <Award size={12} className="text-amber" />
              展示称号
              <select
                value={showTitle}
                onChange={(e) => setShowTitle(e.target.value)}
                className="input-base px-1.5 py-0.5 text-xs"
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
          <button onClick={submit} disabled={busy || !user} className="btn btn-primary btn-sm ml-auto">
            <SendHorizonal size={13} />
            {busy ? "发送中…" : "发送"}
          </button>
        </div>
      </div>

      {treeQuery.isLoading ? (
        <div className="space-y-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex gap-2.5">
              <Skeleton className="h-8 w-8 rounded-full" />
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-3.5 w-28" />
                <Skeleton className="h-3.5 w-3/4" />
              </div>
            </div>
          ))}
        </div>
      ) : !nodes || nodes.length === 0 ? (
        <p className="py-6 text-center text-[13px] text-text2">还没有评论，来抢第一个沙发</p>
      ) : (
        <div className="space-y-4">
          {nodes.map((n) => (
            <CommentItem
              key={n.id}
              node={n}
              allCounts={counts}
              allMine={mine}
              onReply={() =>
                setReplyTo({
                  parentCommentId: n.id,
                  replyToUserId: n.user_id,
                  replyToName: displayName(n.is_anonymous, n.profiles).name,
                })
              }
              onReport={() => setReportId(n.id)}
            />
          ))}
        </div>
      )}

      {reportId && (
        <ReportDialog
          targetType="comment"
          targetId={reportId}
          open={reportId !== null}
          onClose={() => setReportId(null)}
        />
      )}
    </section>
  );
}

function CommentMedia({ images }: { images: string[] }) {
  if (!images || images.length === 0) return null;
  const imgs = images.filter((u) => !isVideoUrl(u));
  const vids = images.filter(isVideoUrl);
  return (
    <div className="mt-1.5 space-y-1.5">
      {imgs.length > 0 && (
        <div className="flex max-w-sm flex-wrap gap-1.5">
          {imgs.map((img, i) => (
            <span key={i} className="relative block h-24 w-24 overflow-hidden rounded-md border border-bd">
              <LazyImg src={img} alt={`评论图片${i + 1}`} className="absolute inset-0 h-full w-full object-cover" />
              {isGifUrl(img) && (
                <span className="absolute bottom-0.5 left-0.5 rounded bg-black/60 px-1 text-[9px] font-bold text-white">GIF</span>
              )}
            </span>
          ))}
        </div>
      )}
      {vids.map((v, i) => (
        <VideoPlayer key={i} src={v} className="max-w-sm" />
      ))}
    </div>
  );
}

function CommentItem({
  node,
  allCounts,
  allMine,
  onReply,
  onReport,
  depth = 0,
}: {
  node: CommentNode;
  allCounts: Record<string, ReactionCounts>;
  allMine: Record<string, ReactionType | null>;
  onReply: () => void;
  onReport: () => void;
  depth?: number;
}) {
  const { name, isAnon } = displayName(node.is_anonymous, node.profiles);
  const counts = allCounts[node.id] ?? emptyCounts();
  const mine = allMine[node.id] ?? null;
  const hasMedia = (node.images?.length ?? 0) > 0;
  return (
    <div className={cn(depth > 0 && "ml-7 border-l border-bd pl-3")}>
      <div className="flex gap-2.5">
        {isAnon ? (
          <Avatar name={name} url={node.profiles?.avatar_url} size={30} isAnon />
        ) : (
          <Link href={`/u/${node.user_id}`} className="shrink-0">
            <Avatar name={name} url={node.profiles?.avatar_url} size={30} />
          </Link>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
            <span className={cn("font-medium", isAnon ? "text-text2" : "text-text")}>{name}</span>
            {node.title_info && !isAnon && <TitleTag name={node.title_info.name} color={node.title_info.color} size="xs" />}
            {!isAnon && node.profiles && <LevelChip level={node.profiles.level} size="xs" />}
            {node.reply_to && (
              <span className="text-text2">
                回复 <span className="font-medium">@{displayName(node.is_anonymous, node.reply_to).name}</span>
              </span>
            )}
            <span className="tnum text-text2">{timeAgo(node.created_at)}</span>
          </div>
          {node.status === "pending" ? (
            <p className="mt-0.5 text-[13px] italic text-text2">该评论正在审核中</p>
          ) : (
            <>
              {node.content && node.content !== " " && (
                <p className="mt-0.5 whitespace-pre-line break-words text-[13px] leading-5">{node.content}</p>
              )}
              {node.status === "published" && <CommentMedia images={node.images ?? []} />}
            </>
          )}
          {node.status === "published" && (
            <div className="mt-1.5 flex items-center gap-3">
              <ReactionBar targetType="comment" targetId={node.id} counts={counts} mine={mine} compact />
              <button onClick={onReply} className="text-xs text-text2 transition-colors hover:text-brand">
                回复
              </button>
              <button onClick={onReport} className="text-text2 transition-colors hover:text-red" aria-label="举报该评论">
                <Flag size={12} />
              </button>
            </div>
          )}
        </div>
      </div>
      {node.children.length > 0 && (
        <div className="mt-3 space-y-3">
          {node.children.map((c) => (
            <CommentItem
              key={c.id}
              node={c}
              allCounts={allCounts}
              allMine={allMine}
              onReply={onReply}
              onReport={onReport}
              depth={depth + 1}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// 保留 Play 引用避免误删（视频占位内部已使用）
void Play;
