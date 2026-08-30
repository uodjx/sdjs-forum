"use client";

import Link from "next/link";
import Image from "next/image";
import { Eye, Film, Flame, MapPin, MessageCircle, Pin, Play } from "lucide-react";
import type { Post, MarketplaceItem, LostFoundItem } from "@/lib/types";
import { Avatar, LevelChip, Tag, TitleTag } from "@/components/ui";
import { VideoPlayer } from "@/components/video-player";
import { isVideoUrl, isGifUrl } from "@/components/media-uploader";
import { displayName, timeAgo, formatNum, cn } from "@/lib/utils";

// GIF 走原生 img 保留动画（next/image 优化会把动图压成静态）
function StaticOrGif({ src, alt, className }: { src: string; alt: string; className?: string }) {
  if (isGifUrl(src)) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={src} alt={alt} loading="lazy" className={cn("object-cover", className)} />
    );
  }
  return (
    <span className="relative block h-full w-full overflow-hidden">
      <Image src={src} alt={alt} fill sizes="160px" className="object-cover" />
    </span>
  );
}

function Thumb({ src, alt }: { src: string; alt: string }) {
  return (
    <span className="relative block aspect-square w-full overflow-hidden rounded-md border border-bd bg-surface2">
      <StaticOrGif src={src} alt={alt} className="h-full w-full" />
      {isGifUrl(src) && (
        <span className="absolute bottom-0.5 left-0.5 rounded bg-black/60 px-1 text-[9px] font-bold text-white">GIF</span>
      )}
    </span>
  );
}

// 详情页大图：保持原始比例，宽度撑满
export function LazyImg({ src, alt, className }: { src: string; alt: string; className?: string }) {
  if (isGifUrl(src)) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={src} alt={alt} loading="lazy" className={cn("w-full rounded-lg border border-bd bg-surface2", className)} />
    );
  }
  return (
    <Image
      src={src}
      alt={alt}
      width={1280}
      height={960}
      sizes="(max-width: 672px) 100vw, 640px"
      className={cn("h-auto w-full rounded-lg border border-bd bg-surface2", className)}
    />
  );
}

export function PostCard({
  post,
  marketplace,
  lostFound,
}: {
  post: Post;
  marketplace?: MarketplaceItem | null;
  lostFound?: LostFoundItem | null;
}) {
  const author = post.profiles ?? null;
  const isAnon = post.is_anonymous || post.boards?.type === "treehole";
  const { name } = displayName(post.is_anonymous, author);
  const board = post.boards;
  const imgs = post.images.filter((u) => !isVideoUrl(u));
  const vids = post.images.filter(isVideoUrl);

  return (
    <article className="card card-hover p-4">
      <div className="flex items-start gap-3">
        {isAnon ? (
          <Avatar name={name} url={author?.avatar_url} size={36} isAnon />
        ) : (
          <Link href={`/u/${post.user_id}`} className="shrink-0">
            <Avatar name={name} url={author?.avatar_url} size={36} />
          </Link>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-text2">
            <span className={cn("font-medium", isAnon ? "text-text2" : "text-text")}>{name}</span>
            {post.title_info && !isAnon && <TitleTag name={post.title_info.name} color={post.title_info.color} size="xs" />}
            {!isAnon && author && <LevelChip level={author.level} size="xs" />}
            {board && (
              <Link href={`/board/${post.board_id}`} className="shrink-0">
                <Tag color={board.color}>
                  {board.name}
                </Tag>
              </Link>
            )}
            <span className="tnum">{timeAgo(post.created_at)}</span>
          </div>

          <div className="mt-1 flex items-center gap-2">
            {post.is_pinned && (
              <span className="pill shrink-0 bg-[color-mix(in_srgb,var(--red)_10%,transparent)] text-red">
                <Pin size={11} /> 置顶
              </span>
            )}
            {post.is_essence && (
              <span className="pill shrink-0 bg-[color-mix(in_srgb,var(--amber)_12%,transparent)] text-amber">
                精华
              </span>
            )}
            <Link href={`/post/${post.id}`} className="min-w-0">
              <h2 className="truncate text-[15px] font-semibold leading-6 transition-colors hover:text-brand">
                {post.title}
              </h2>
            </Link>
          </div>

          {post.content && (
            <Link href={`/post/${post.id}`} className="mt-0.5 block">
              <p className="clamp-2 text-[13px] leading-5 text-text2">{post.content}</p>
            </Link>
          )}

          {lostFound && (
            <div className="mt-2 rounded-md border-l-2 px-3 py-1.5 text-xs" style={{ borderColor: "var(--green)", background: "color-mix(in srgb, var(--green) 6%, transparent)" }}>
              <span className="font-medium">
                {lostFound.type === "lost" ? "丢失" : "捡到"}：{lostFound.item_name}
              </span>
              <span className="ml-2 inline-flex items-center gap-1 text-text2">
                <MapPin size={11} /> {lostFound.location}
                {lostFound.happen_time ? ` · ${lostFound.happen_time}` : ""}
              </span>
            </div>
          )}
          {marketplace && (
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
              <span className="tnum text-[15px] font-semibold text-red">
                ¥{Number(marketplace.price).toFixed(marketplace.price % 1 === 0 ? 0 : 2)}
              </span>
              {marketplace.condition && <Tag>{marketplace.condition}</Tag>}
              {marketplace.is_sold ? (
                <span className="pill bg-surface2 text-text2 line-through">已售出</span>
              ) : null}
            </div>
          )}

          {/* 图片/GIF 缩略图 */}
          {imgs.length > 0 && (
            <div className={cn("mt-2 grid gap-1.5", imgs.length === 1 ? "max-w-28 grid-cols-1" : "max-w-56 grid-cols-3")}>
              {imgs.slice(0, 3).map((img, i) => (
                <Thumb key={i} src={img} alt={`${post.title} 图片${i + 1}`} />
              ))}
              {imgs.length > 3 && (
                <span className="flex aspect-square items-center justify-center rounded-md border border-bd bg-surface2 text-xs text-text2">
                  +{imgs.length - 3}
                </span>
              )}
            </div>
          )}

          {/* 视频：列表页仅显示占位，点击后加载 */}
          {vids.length > 0 && (
            <div className={cn("mt-2", imgs.length > 0 ? "max-w-56" : "max-w-xs")}>
              <VideoPlayer src={vids[0]} compact={imgs.length > 0} className={imgs.length > 0 ? "h-20" : undefined} />
              {vids.length > 1 && (
                <span className="mt-1 inline-flex items-center gap-1 text-[11px] text-text2">
                  <Film size={11} /> 共 {vids.length} 个视频
                </span>
              )}
            </div>
          )}

          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text2">
            <span className="inline-flex items-center gap-1 tnum">
              <MessageCircle size={13} /> {formatNum(post.comment_count)}
            </span>
            <span className="inline-flex items-center gap-1 tnum">
              <Eye size={13} /> {formatNum(post.view_count)}
            </span>
            {post.reaction_count > 0 && (
              <span className="inline-flex items-center gap-1 tnum">
                <Flame size={13} /> {formatNum(post.reaction_count)}
              </span>
            )}
            {(vids.length > 0 || post.images.some(isGifUrl)) && (
              <span className="inline-flex items-center gap-1">
                {vids.length > 0 && <Play size={12} />}
                {post.images.some(isGifUrl) && <span className="rounded bg-black/60 px-1 text-[9px] font-bold text-white">GIF</span>}
              </span>
            )}
            {post.status === "pending" && <Tag color="var(--amber)">审核中</Tag>}
          </div>
        </div>
      </div>
    </article>
  );
}
