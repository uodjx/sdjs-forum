// 数据库类型定义（与 supabase/schema.sql 对应）

export interface Profile {
  id: string;
  username: string;
  anonymous_name: string;
  avatar_url: string | null;
  bio: string | null;
  role: "user" | "moderator" | "admin";
  level: number;
  exp: number;
  points: number;
  streak_count: number;
  last_checkin_date: string | null;
  is_banned: boolean;
  ban_reason: string | null;
  created_at: string;
}

export interface Board {
  id: string;
  name: string;
  description: string | null;
  icon: string;
  color: string;
  type: "normal" | "lost_found" | "marketplace" | "treehole";
  sort_order: number;
}

export interface WeeklyTopic {
  id: string;
  title: string;
  description: string | null;
  start_date: string;
  end_date: string;
  is_active: boolean;
}

export interface PostAuthor {
  username: string;
  anonymous_name: string;
  avatar_url: string | null;
  level: number;
}

export interface Post {
  id: string;
  board_id: string;
  user_id: string;
  title: string;
  content: string;
  images: string[];
  is_anonymous: boolean;
  is_pinned: boolean;
  is_essence: boolean;
  status: "published" | "pending" | "deleted";
  view_count: number;
  comment_count: number;
  reaction_count: number;
  topic_id: string | null;
  title_id: string | null;
  created_at: string;
  last_activity_at: string;
  profiles?: PostAuthor | null;
  boards?: Pick<Board, "name" | "icon" | "color" | "type"> | null;
  title_info?: Pick<Title, "name" | "color"> | null;
}

export interface Comment {
  id: string;
  post_id: string;
  user_id: string;
  parent_comment_id: string | null;
  reply_to_user_id: string | null;
  content: string;
  images: string[];
  is_anonymous: boolean;
  status: "published" | "pending" | "deleted";
  reaction_count: number;
  title_id: string | null;
  created_at: string;
  profiles?: PostAuthor | null;
  reply_to?: PostAuthor | null;
  title_info?: Pick<Title, "name" | "color"> | null;
}

export interface Title {
  id: string;
  name: string;
  color: string;
  description: string | null;
  created_at: string;
}

export interface UserTitle {
  id: string;
  user_id: string;
  title_id: string;
  granted_at: string;
  titles?: Pick<Title, "name" | "color" | "description"> | null;
}

export type ReactionType = "like" | "haha" | "wow" | "sad" | "stunned";

export interface ReactionCounts {
  like: number;
  haha: number;
  wow: number;
  sad: number;
  stunned: number;
}

export interface Reaction {
  id: string;
  target_type: "post" | "comment";
  target_id: string;
  user_id: string;
  reaction_type: ReactionType;
}

export interface Poll {
  id: string;
  post_id: string;
  question: string;
  poll_options: PollOption[];
}
export interface PollOption {
  id: string;
  poll_id: string;
  option_text: string;
  vote_count: number;
  sort_order: number;
}

export interface LostFoundItem {
  id: string;
  post_id: string;
  item_name: string;
  location: string;
  happen_time: string | null;
  contact_info: string;
  type: "lost" | "found";
}

export interface MarketplaceItem {
  id: string;
  post_id: string;
  price: number;
  is_sold: boolean;
  condition: string | null;
}

export interface Notification {
  id: string;
  user_id: string;
  type: "reply" | "reaction" | "mention" | "message" | "system" | "favorite";
  content: string;
  link: string | null;
  from_user_id: string | null;
  is_read: boolean;
  created_at: string;
  profiles?: PostAuthor | null;
}

export interface Message {
  id: string;
  sender_id: string;
  receiver_id: string;
  content: string;
  is_read: boolean;
  created_at: string;
}

export interface Report {
  id: string;
  target_type: "post" | "comment" | "user";
  target_id: string;
  reporter_id: string;
  reason: string;
  detail: string | null;
  status: "pending" | "resolved" | "dismissed";
  created_at: string;
  profiles?: PostAuthor | null;
}

export interface Draft {
  id: string;
  user_id: string;
  board_id: string | null;
  title: string;
  content: string;
  images: string[];
  is_anonymous: boolean;
  poll_question: string;
  poll_options: string[];
  extra: Record<string, unknown> | null;
  updated_at: string;
}

export interface SensitiveWord {
  id: string;
  word: string;
  level: "block" | "review";
}

export interface UserBadge {
  id: string;
  user_id: string;
  badge_key: string;
  awarded_at: string;
}
