import type { PostAuthor, ReactionCounts } from "./types";
import { LEVELS, levelTitle } from "./constants";

export function emptyCounts(): ReactionCounts {
  return { like: 0, haha: 0, wow: 0, sad: 0, stunned: 0 };
}

export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

// 相对时间
export function timeAgo(iso: string): string {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return "";
  const diff = Date.now() - t;
  const min = Math.floor(diff / 60000);
  if (min < 1) return "刚刚";
  if (min < 60) return `${min} 分钟前`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} 小时前`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d} 天前`;
  return new Date(iso).toLocaleDateString("zh-CN");
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("zh-CN", { year: "numeric", month: "long", day: "numeric" });
}

// 展示名：匿名帖一律显示匿名昵称（数据库保留真实 user_id 供管理端追溯）
export function displayName(
  isAnonymous: boolean,
  author: PostAuthor | null | undefined,
  fallbackAnon = "匿名同学"
): { name: string; isAnon: boolean } {
  if (isAnonymous) return { name: author?.anonymous_name || fallbackAnon, isAnon: true };
  return { name: author?.username || "未知用户", isAnon: false };
}

export function formatNum(n: number): string {
  if (n >= 10000) return `${(n / 10000).toFixed(1)}w`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(n);
}

// 当前等级升到下一级还差多少经验
export function expProgress(level: number, exp: number): { next: number; remain: number; pct: number; title: string } {
  const nextLevel = LEVELS.find((l) => l.min > exp);
  if (!nextLevel) return { next: exp, remain: 0, pct: 100, title: levelTitle(level) };
  return {
    next: nextLevel.min,
    remain: nextLevel.min - exp,
    pct: Math.min(100, Math.round((exp / nextLevel.min) * 100)),
    title: levelTitle(level),
  };
}

// 从评论文本提取 @用户名 列表
export function extractMentions(text: string): string[] {
  const matches = text.match(/@([\u4e00-\u9fa5A-Za-z0-9_]+)/g) || [];
  return [...new Set(matches.map((m) => m.slice(1)))].slice(0, 5);
}

export function truncate(s: string, n: number): string {
  return s.length > n ? s.slice(0, n) + "…" : s;
}

// 用户名注册 → 内部映射为伪邮箱（<username>@sdjs.local），Supabase Auth 以邮箱为登录标识
export function toEmail(username: string): string {
  return `${username.trim().toLowerCase()}@sdjs.local`;
}
