"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bookmark, BookmarkCheck, Eye, Flag, Link2, MapPin,
  MessageSquare, Pin, ShieldCheck, ShoppingBag, Star, Trash2, Ban,
} from "lucide-react";
import type { LostFoundItem, MarketplaceItem, Poll, Post } from "@/lib/types";
import { fetchReactionStats, fetchBlockedIds } from "@/lib/queries";
import type { ReactionCounts, ReactionType } from "@/lib/types";
import { emptyCounts } from "@/lib/utils";
import { ReactionBar } from "@/components/reaction-bar";
import { Avatar, LevelChip, Tag, Spinner, ConfirmButton, Empty, TitleTag } from "@/components/ui";
import { PollBox } from "@/components/poll";
import { CommentSection } from "@/components/comment-section";
import { LazyImg } from "@/components/post-card";
import { VideoPlayer } from "@/components/video-player";
import { isVideoUrl } from "@/components/media-uploader";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { displayName, timeAgo, formatNum, cn } from "@/lib/utils";
import { toast } from "sonner";

const ReportDialog = dynamic(() => import("@/components/report-dialog").then((m) => m.ReportDialog), { ssr: false });

interface PostBundle {
  post: Post;
  commentBlockedIds: string[];
  counts: ReactionCounts;
  mine: ReactionType | null;
  faved: boolean;
  poll: (Poll & { myOptionId: string | null }) | null;
  lf: LostFoundItem | null;
  mp: MarketplaceItem | null;
  blocked: boolean;
}

export default function PostPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { user, profile } = useSession();
  const qc = useQueryClient();
  const [reportOpen, setReportOpen] = useState(false);

  const bundleQuery = useQuery({
    queryKey: ["post", id, user?.id ?? "anon"],
    queryFn: async (): Promise<PostBundle | null> => {
      const { data: p } = await supabase()
        .from("posts")
        .select("*, profiles(username,anonymous_name,avatar_url,level), boards(id,name,icon,color,type), title_info:titles(name,color)")
        .eq("id", id)
        .maybeSingle();
      const post = (p as unknown as Post) ?? null;
      if (!post || post.status === "deleted") return null;

      const uid = user?.id ?? null;
      const stats = await fetchReactionStats("post", [id], uid);

      let faved = false;
      let blocked = false;
      if (user) {
        const { count } = await supabase()
          .from("favorites")
          .select("id", { count: "exact", head: true })
          .eq("user_id", user.id)
          .eq("post_id", id);
        faved = (count ?? 0) > 0;
        const { data: bl } = await supabase()
          .from("blacklist")
          .select("blocked_user_id")
          .eq("user_id", user.id)
          .eq("blocked_user_id", post.user_id)
          .maybeSingle();
        blocked = Boolean(bl);
      }

      const { data: pollData } = await supabase()
        .from("polls")
        .select("*, poll_options(*)")
        .eq("post_id", id)
        .maybeSingle();
      let poll: PostBundle["poll"] = null;
      if (pollData) {
        let myOptionId: string | null = null;
        if (user) {
          const { data: v } = await supabase()
            .from("poll_votes")
            .select("option_id")
            .eq("poll_id", pollData.id)
            .eq("user_id", user.id)
            .maybeSingle();
          myOptionId = v?.option_id ?? null;
        }
        poll = { ...(pollData as unknown as Poll), myOptionId };
      }

      const { data: lfData } = await supabase().from("lost_found_items").select("*").eq("post_id", id).maybeSingle();
      const { data: mpData } = await supabase().from("marketplace_items").select("*").eq("post_id", id).maybeSingle();

      const commentBlockedIds = user ? await fetchBlockedIds(user.id) : [];
      return {
        post,
        commentBlockedIds,
        counts: stats.byId[id] ?? emptyCounts(),
        mine: stats.mine[id] ?? null,
        faved,
        poll,
        lf: (lfData as LostFoundItem) ?? null,
        mp: (mpData as MarketplaceItem) ?? null,
        blocked,
      };
    },
  });

  const bundle = bundleQuery.data ?? null;

  // 浏览计数：进入页面 +1
  useEffect(() => {
    if (bundle?.post) supabase().rpc("bump_view", { pid: id }).then(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, Boolean(bundle?.post)]);

  if (bundleQuery.isSuccess && !bundle)
    return (
      <div className="mx-auto max-w-2xl py-10">
        <Empty icon={<MessageSquare size={20} strokeWidth={1.75} />} text="帖子不存在或已被删除" />
      </div>
    );
  if (bundleQuery.isLoading || !bundle) return <Spinner />;

  const { post, counts, mine, faved, poll, lf, mp, blocked, commentBlockedIds } = bundle;
  const isAnon = post.is_anonymous || post.boards?.type === "treehole";
  const { name } = displayName(post.is_anonymous, post.profiles);
  const isMine = user?.id === post.user_id;
  const isMod = profile?.role === "admin" || profile?.role === "moderator";

  const invalidate = () => qc.invalidateQueries({ queryKey: ["post", id] });

  const onFav = async () => {
    if (!user) {
      router.push("/login");
      return;
    }
    if (faved) {
      await supabase().from("favorites").delete().match({ user_id: user.id, post_id: post.id });
      toast("已取消收藏");
    } else {
      await supabase().from("favorites").insert({ user_id: user.id, post_id: post.id });
      toast.success("已收藏");
    }
    invalidate();
  };

  const modAction = async (fields: Partial<Post>, label: string) => {
    const { error } = await supabase().from("posts").update(fields).eq("id", post.id);
    if (error) {
      toast.error("操作失败：" + error.message);
      return;
    }
    toast.success(label);
    invalidate();
  };

  const deletePost = async () => {
    const { error } = await supabase().from("posts").update({ status: "deleted" }).eq("id", post.id);
    if (error) {
      toast.error("删除失败：" + error.message);
      return;
    }
    toast.success("帖子已删除");
    router.push("/");
  };

  const markSold = async () => {
    const { error } = await supabase().from("marketplace_items").update({ is_sold: true }).eq("post_id", post.id);
    if (error) {
      toast.error("操作失败");
      return;
    }
    toast.success("已标记为售出");
    invalidate();
  };

  const blockAuthor = async () => {
    if (!user) return;
    const { error } = await supabase().from("blacklist").insert({ user_id: user.id, blocked_user_id: post.user_id });
    if (error) {
      toast.error("拉黑失败（可能已拉黑）");
      return;
    }
    toast.success("已拉黑，将不再看到 TA 的内容");
    router.push("/");
  };

  const share = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.success("链接已复制，去分享吧");
    } catch {
      toast.error("复制失败，请手动复制地址栏");
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <article className="card p-5">
        <div className="mb-3 flex flex-wrap items-center gap-1.5 text-xs">
          {post.boards && (
            <Link href={`/board/${post.board_id}`}>
              <Tag color={post.boards.color}>{post.boards.name}</Tag>
            </Link>
          )}
          {post.is_pinned && (
            <Tag color="var(--red)">
              <Pin size={11} /> 置顶
            </Tag>
          )}
          {post.is_essence && <Tag color="var(--amber)">精华</Tag>}
          {post.status === "pending" && <Tag color="var(--amber)">审核中</Tag>}
        </div>

        <h1 className="text-xl font-semibold leading-snug tracking-tight sm:text-2xl">{post.title}</h1>

        <div className="mt-3 flex items-center gap-2.5">
          {isAnon ? (
            <Avatar name={name} url={post.profiles?.avatar_url} size={36} isAnon />
          ) : (
            <Link href={`/u/${post.user_id}`}>
              <Avatar name={name} url={post.profiles?.avatar_url} size={36} />
            </Link>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className={cn("text-sm font-medium", isAnon && "text-text2")}>{name}</span>
              {post.title_info && !isAnon && <TitleTag name={post.title_info.name} color={post.title_info.color} />}
              {!isAnon && post.profiles && <LevelChip level={post.profiles.level} />}
            </div>
            <p className="tnum flex items-center gap-1 text-[11px] text-text2">
              {timeAgo(post.created_at)} · <Eye size={11} /> {formatNum(post.view_count)}
            </p>
          </div>
        </div>

        {post.content && (
          <div className="mt-4 whitespace-pre-line break-words text-[15px] leading-7">{post.content}</div>
        )}

        {lf && (
          <div
            className="mt-4 rounded-lg border-l-2 px-3.5 py-3 text-[13px]"
            style={{ borderColor: "var(--green)", background: "color-mix(in srgb, var(--green) 5%, transparent)" }}
          >
            <p>
              <span className="font-medium">{lf.type === "lost" ? "丢失物品" : "捡到物品"}：</span>
              {lf.item_name}
            </p>
            <p className="mt-0.5 flex items-center gap-1 text-text2">
              <MapPin size={12} /> {lf.location}
              {lf.happen_time ? ` · ${lf.happen_time}` : ""}
            </p>
            <p className="mt-0.5">
              <span className="text-text2">联系方式：</span>
              {lf.contact_info}
            </p>
          </div>
        )}

        {mp && (
          <div
            className="mt-4 flex flex-wrap items-center gap-3 rounded-lg border-l-2 px-3.5 py-3 text-[13px]"
            style={{ borderColor: "var(--brand)", background: "color-mix(in srgb, var(--brand) 4%, transparent)" }}
          >
            <span className="tnum inline-flex items-center gap-1 text-xl font-semibold text-red">
              <ShoppingBag size={16} className="text-text2" />¥{Number(mp.price).toFixed(mp.price % 1 === 0 ? 0 : 2)}
            </span>
            {mp.condition && <Tag>{mp.condition}</Tag>}
            {mp.is_sold ? (
              <span className="pill bg-surface2 text-text2 line-through">已售出</span>
            ) : isMine ? (
              <button onClick={markSold} className="btn btn-sm border-green text-green">
                标记已售出
              </button>
            ) : (
              <span className="text-xs text-text2">感兴趣？评论区或私信联系</span>
            )}
          </div>
        )}

        {post.images.filter((u) => !isVideoUrl(u)).length > 0 && (
          <div className="mt-4 space-y-2">
            {post.images.filter((u) => !isVideoUrl(u)).map((img, i) => (
              <LazyImg key={i} src={img} alt={`${post.title} 配图${i + 1}`} />
            ))}
          </div>
        )}

        {post.images.filter(isVideoUrl).length > 0 && (
          <div className="mt-4 space-y-2">
            {post.images.filter(isVideoUrl).map((v, i) => (
              <VideoPlayer key={i} src={v} />
            ))}
          </div>
        )}

        {poll && (
          <div className="mt-4">
            <PollBox poll={poll} myOptionId={poll.myOptionId} />
          </div>
        )}

        <div className="mt-4 border-t border-bd pt-3.5">
          {post.status === "published" ? (
            <ReactionBar
              targetType="post"
              targetId={post.id}
              counts={counts}
              mine={mine}
              onNeedLogin={() => toast.error("登录后才能发表反应")}
            />
          ) : (
            <p className="text-[13px] italic text-text2">该帖正在审核中，审核通过后开放互动</p>
          )}
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <button onClick={onFav} className={cn("btn btn-sm", faved ? "border-amber text-amber" : "btn-secondary")}>
            {faved ? <BookmarkCheck size={14} /> : <Bookmark size={14} />}
            {faved ? "已收藏" : "收藏"}
          </button>
          <button onClick={share} className="btn btn-secondary btn-sm">
            <Link2 size={14} /> 分享
          </button>
          {user && !isMine && !isAnon && (
            <>
              <button onClick={() => setReportOpen(true)} className="btn btn-secondary btn-sm">
                <Flag size={14} /> 举报
              </button>
              <Link href={`/messages?to=${post.user_id}`} className="btn btn-secondary btn-sm">
                私信
              </Link>
              <button onClick={blockAuthor} className="btn btn-danger btn-sm">
                <Ban size={14} /> 拉黑
              </button>
            </>
          )}
        </div>

        {isMod && (
          <div className="mt-3.5 flex flex-wrap items-center gap-2 border-t border-bd pt-3.5">
            <span className="flex items-center gap-1 text-[11px] text-text2">
              <ShieldCheck size={12} /> 管理操作
            </span>
            <button onClick={() => modAction({ is_pinned: !post.is_pinned }, post.is_pinned ? "已取消置顶" : "已置顶")} className="btn btn-secondary btn-sm">
              <Pin size={12} /> {post.is_pinned ? "取消置顶" : "置顶"}
            </button>
            <button onClick={() => modAction({ is_essence: !post.is_essence }, post.is_essence ? "已取消精华" : "已加精华")} className="btn btn-secondary btn-sm">
              <Star size={12} /> {post.is_essence ? "取消精华" : "加精华"}
            </button>
            <ConfirmButton
              onConfirm={deletePost}
              title="删除帖子"
              message="删除后前台不再显示，确定吗？"
              className="btn btn-danger btn-sm"
            >
              <Trash2 size={12} /> 删除
            </ConfirmButton>
          </div>
        )}
      </article>

      {blocked ? (
        <div className="card p-6 text-center text-[13px] text-text2">你已拉黑该用户，评论区已隐藏</div>
      ) : (
        <CommentSection postId={post.id} blockedIds={commentBlockedIds} />
      )}

      <ReportDialog targetType="post" targetId={post.id} open={reportOpen} onClose={() => setReportOpen(false)} />
    </div>
  );
}
