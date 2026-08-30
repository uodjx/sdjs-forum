"use client";

import { supabase, translateDbError } from "./supabase";
import type { Post, Comment, ReactionType, ReactionCounts, UserTitle } from "./types";
import { emptyCounts } from "./utils";

export type PostSort = "latest" | "hot" | "reply";

export interface FetchPostsOpts {
  boardId?: string;
  topicId?: string;
  authorId?: string;
  status?: "published" | "pending" | "all";
  sort?: PostSort;
  search?: string;
  favoriteOf?: string;
  limit?: number;
  page?: number;
}

export interface PostsPage {
  posts: Post[];
  hasMore: boolean;
}

export async function fetchPosts(opts: FetchPostsOpts = {}): Promise<PostsPage> {
  const limit = opts.limit ?? 20;
  const page = opts.page ?? 0;
  let q = supabase()
    .from("posts")
    .select("*, profiles(username,anonymous_name,avatar_url,level), boards(id,name,icon,color,type), title_info:titles(name,color)")
    .range(page * limit, page * limit + limit);

  if (opts.status === "all") {
    // 作者或管理端查自己的帖子时使用
  } else {
    q = q.eq("status", opts.status ?? "published");
  }
  if (opts.boardId) q = q.eq("board_id", opts.boardId);
  if (opts.topicId) q = q.eq("topic_id", opts.topicId);
  if (opts.authorId) q = q.eq("user_id", opts.authorId);
  if (opts.search) q = q.or(`title.ilike.%${opts.search}%,content.ilike.%${opts.search}%`);

  if (opts.favoriteOf) {
    // 收藏列表：通过 favorites 关联查询
    const { data } = await supabase()
      .from("favorites")
      .select("posts(*, profiles(username,anonymous_name,avatar_url,level), boards(id,name,icon,color,type), title_info:titles(name,color)), post_id, created_at")
      .eq("user_id", opts.favoriteOf)
      .order("created_at", { ascending: false })
      .range(page * limit, page * limit + limit);
    const rows = (data ?? []) as unknown as { posts: Post; post_id: string }[];
    const posts = rows.map((r) => r.posts).filter(Boolean);
    return { posts, hasMore: posts.length > limit };
  }

  const ascending = false;
  if (opts.sort === "hot") q = q.order("reaction_count", { ascending }).order("comment_count", { ascending });
  else if (opts.sort === "reply") q = q.order("comment_count", { ascending });
  else q = q.order("is_pinned", { ascending: false }).order("last_activity_at", { ascending });

  const { data, error } = await q;
  if (error) throw new Error(translateDbError(error.message));
  const posts = (data as unknown as Post[]) ?? [];
  return { posts, hasMore: posts.length > limit };
}

// 今日之星 / 热帖榜数据
export async function fetchHotPosts(sinceIso: string, limit = 5): Promise<Post[]> {
  const { data } = await supabase()
    .from("posts")
    .select("*, profiles(username,anonymous_name,avatar_url,level), boards(name,icon,color,type), title_info:titles(name,color)")
    .eq("status", "published")
    .gte("created_at", sinceIso)
    .order("reaction_count", { ascending: false })
    .order("comment_count", { ascending: false })
    .limit(limit);
  return (data as unknown as Post[]) ?? [];
}

export async function fetchPost(id: string): Promise<Post | null> {
  const { data } = await supabase()
    .from("posts")
    .select("*, profiles(username,anonymous_name,avatar_url,level), boards(id,name,icon,color,type), title_info:titles(name,color)")
    .eq("id", id)
    .maybeSingle();
  return (data as unknown as Post) ?? null;
}

export interface CommentNode extends Comment {
  children: CommentNode[];
}

export async function fetchComments(postId: string): Promise<CommentNode[]> {
  const { data, error } = await supabase()
    .from("comments")
    .select(
      "*, profiles!comments_user_id_fkey(username,anonymous_name,avatar_url,level), reply_to:profiles!comments_reply_to_user_id_fkey(username,anonymous_name), title_info:titles(name,color)"
    )
    .eq("post_id", postId)
    .order("created_at", { ascending: true });
  if (error) throw new Error(translateDbError(error.message));
  const flat = (data as unknown as Comment[]) ?? [];
  const byId = new Map<string, CommentNode>();
  const roots: CommentNode[] = [];
  for (const c of flat) byId.set(c.id, { ...c, children: [] });
  for (const node of byId.values()) {
    if (node.parent_comment_id && byId.has(node.parent_comment_id)) {
      byId.get(node.parent_comment_id)!.children.push(node);
    } else {
      roots.push(node);
    }
  }
  return roots.reverse(); // 新评论在前
}

// 某批帖子的反应计数 + 我的反应
export async function fetchReactionStats(
  targetType: "post" | "comment",
  ids: string[],
  myUserId?: string | null
): Promise<{ byId: Record<string, ReactionCounts>; mine: Record<string, ReactionType | null> }> {
  const byId: Record<string, ReactionCounts> = {};
  const mine: Record<string, ReactionType | null> = {};
  ids.forEach((id) => {
    byId[id] = emptyCounts();
    mine[id] = null;
  });
  if (ids.length === 0) return { byId, mine };
  const { data } = await supabase()
    .from("reactions")
    .select("target_id,reaction_type,user_id")
    .eq("target_type", targetType)
    .in("target_id", ids);
  for (const r of (data ?? []) as { target_id: string; reaction_type: ReactionType; user_id: string }[]) {
    if (!byId[r.target_id]) byId[r.target_id] = emptyCounts();
    if (r.reaction_type in byId[r.target_id]) byId[r.target_id][r.reaction_type] += 1;
    if (myUserId && r.user_id === myUserId) mine[r.target_id] = r.reaction_type;
  }
  return { byId, mine };
}

export async function isFavorited(postId: string, userId: string): Promise<boolean> {
  const { count } = await supabase()
    .from("favorites")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("post_id", postId);
  return (count ?? 0) > 0;
}

export async function toggleFavorite(postId: string, userId: string): Promise<boolean> {
  const fav = await isFavorited(postId, userId);
  if (fav) {
    await supabase().from("favorites").delete().match({ user_id: userId, post_id: postId });
    return false;
  }
  await supabase().from("favorites").insert({ user_id: userId, post_id: postId });
  return true;
}


// 用户被授予的称号（含称号详情）
export async function fetchUserTitles(userId: string): Promise<UserTitle[]> {
  const { data } = await supabase()
    .from("user_titles")
    .select("*, titles(name, color, description)")
    .eq("user_id", userId);
  return ((data ?? []) as unknown as UserTitle[]) ?? [];
}

// 黑名单 id 列表（用于前台内容过滤）
export async function fetchBlockedIds(userId: string): Promise<string[]> {
  const { data } = await supabase()
    .from("blacklist")
    .select("blocked_user_id")
    .eq("user_id", userId);
  return ((data ?? []) as { blocked_user_id: string }[]).map((r) => r.blocked_user_id);
}

export function filterBlocked<T extends { user_id?: string }>(rows: T[], blocked: string[]): T[] {
  if (blocked.length === 0) return rows;
  return rows.filter((r) => !r.user_id || !blocked.includes(r.user_id));
}
