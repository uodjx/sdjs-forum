import type { ReactionType } from "./types";

// 多元反应
export const REACTIONS: { key: ReactionType; emoji: string; label: string }[] = [
  { key: "like", emoji: "👍", label: "赞" },
  { key: "haha", emoji: "😂", label: "哈哈" },
  { key: "wow", emoji: "😮", label: "震惊" },
  { key: "sad", emoji: "😢", label: "难过" },
  { key: "stunned", emoji: "🤝", label: "蚌埠住了" },
];

// 等级：经验阈值 + 称号
export const LEVELS: { min: number; title: string }[] = [
  { min: 0, title: "论坛新人" },
  { min: 50, title: "潜水员" },
  { min: 150, title: "冒泡中" },
  { min: 300, title: "活跃分子" },
  { min: 600, title: "小红花" },
  { min: 1000, title: "水王" },
  { min: 1600, title: "版面之光" },
  { min: 2500, title: "校园传说" },
  { min: 4000, title: "风云人物" },
  { min: 6000, title: "神仙学长" },
];

export function levelTitle(level: number): string {
  return LEVELS[Math.min(Math.max(level, 1), LEVELS.length) - 1].title;
}

// 称号由管理员在后台创建并授予用户（见 titles / user_titles 表），
// 前端不再有自动触发的成就徽章。

// 通知类型文案
export const NOTIF_META: Record<string, { icon: string; label: string }> = {
  reply: { icon: "💬", label: "回复" },
  reaction: { icon: "👆", label: "反应" },
  mention: { icon: "📣", label: "提到你" },
  message: { icon: "✉️", label: "私信" },
  favorite: { icon: "⭐", label: "收藏" },
  system: { icon: "🔔", label: "系统" },
};

export const BOARD_TYPE_META: Record<string, { label: string; hint: string }> = {
  normal: { label: "普通", hint: "" },
  lost_found: { label: "失物招领", hint: "请填写物品、地点、时间和联系方式，方便大家帮你" },
  marketplace: { label: "二手交易", hint: "请填写价格和商品描述，卖掉后记得标记" },
  treehole: { label: "树洞", hint: "这里是匿名区，大家只看得到你的匿名昵称" },
};

export const PAGE_SIZE = 20;
