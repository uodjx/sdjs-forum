"use client";

import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { cn, expProgress } from "@/lib/utils";
import { levelTitle } from "@/lib/constants";
import { AlertCircle, Inbox, X } from "lucide-react";

// ---------- 头像 ----------
const AVATAR_COLORS = ["#64748B", "#6366F1", "#0D9488", "#B45309", "#9F1239"];
export function avatarColor(seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) | 0;
  return AVATAR_COLORS[Math.abs(h) % AVATAR_COLORS.length];
}

export function Avatar({
  name,
  url,
  size = 36,
  isAnon = false,
}: {
  name: string;
  url?: string | null;
  size?: number;
  isAnon?: boolean;
}) {
  const style = { width: size, height: size, fontSize: Math.round(size * 0.42) };
  if (url && !isAnon) {
    return (
      <span
        className="inline-block shrink-0 overflow-hidden rounded-full border border-bd bg-surface2"
        style={{ width: size, height: size }}
      >
        <Image
          src={url}
          alt={name}
          width={size * 2}
          height={size * 2}
          className="h-full w-full object-cover"
        />
      </span>
    );
  }
  return (
    <span
      className="inline-flex shrink-0 select-none items-center justify-center rounded-full font-medium text-white"
      style={{ ...style, background: isAnon ? "#8B8B96" : avatarColor(name) }}
      aria-hidden
    >
      {isAnon ? "匿" : name.slice(0, 1).toUpperCase()}
    </span>
  );
}

// ---------- 等级徽章 ----------
export function LevelChip({ level, size = "sm" }: { level: number; size?: "sm" | "xs" }) {
  const high = level >= 7;
  return (
    <span
      className={cn(
        "pill tnum border",
        size === "sm" ? "px-1.5 text-[11px]" : "px-1 text-[10px]",
        high
          ? "border-transparent bg-brand text-white"
          : "border-bd bg-brandsoft text-brand"
      )}
      title={`Lv.${level} ${levelTitle(level)}`}
    >
      Lv.{level}
    </span>
  );
}

export function ExpBar({ level, exp }: { level: number; exp: number }) {
  const { pct, remain, title } = expProgress(level, exp);
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs text-text2">
        <span>{title}</span>
        <span className="tnum">{remain > 0 ? `距下一级还差 ${remain} 经验` : "已满级"}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-surface2">
        <div className="h-full rounded-full bg-brand transition-[width] duration-300" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

// ---------- 管理员授予的称号标签 ----------
export function TitleTag({ name, color, size = "sm" }: { name: string; color: string; size?: "sm" | "xs" }) {
  return (
    <span
      className={cn("pill border", size === "sm" ? "text-[11px]" : "text-[10px]")}
      style={{
        color,
        borderColor: `color-mix(in srgb, ${color} 45%, transparent)`,
        background: `color-mix(in srgb, ${color} 10%, transparent)`,
      }}
      title={`称号：${name}`}
    >
      {name}
    </span>
  );
}

// ---------- 标签 ----------
export function Tag({
  children,
  color,
  className,
}: {
  children: ReactNode;
  color?: string;
  className?: string;
}) {
  if (!color) {
    return <span className={cn("pill border border-bd bg-surface2 text-text2", className)}>{children}</span>;
  }
  return (
    <span className={cn("pill", className)} style={{ background: `color-mix(in srgb, ${color} 12%, transparent)`, color }}>
      {children}
    </span>
  );
}

// ---------- 骨架屏 ----------
export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("skeleton", className)} aria-hidden />;
}

export function PostCardSkeleton() {
  return (
    <div className="card p-4">
      <div className="flex items-start gap-3">
        <Skeleton className="h-9 w-9 rounded-full" />
        <div className="flex-1 space-y-2">
          <div className="flex gap-2">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-4 w-16" />
          </div>
          <Skeleton className="h-5 w-3/4" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      </div>
    </div>
  );
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-10 text-text2" role="status">
      <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-bd border-t-brand" />
      {label && <span className="text-sm">{label}</span>}
    </div>
  );
}

// ---------- 空状态 ----------
export function Empty({
  icon,
  text,
  hint,
  children,
}: {
  icon?: ReactNode;
  text: string;
  hint?: string;
  children?: ReactNode;
}) {
  return (
    <div className="card flex flex-col items-center justify-center px-6 py-12 text-center">
      <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-surface2 text-text2">
        {icon ?? <Inbox size={20} strokeWidth={1.75} />}
      </span>
      <p className="text-sm font-medium">{text}</p>
      {hint && <p className="mt-1 text-xs text-text2">{hint}</p>}
      {children && <div className="mt-4">{children}</div>}
    </div>
  );
}

// ---------- 弹窗 ----------
export function Modal({
  open,
  onClose,
  title,
  children,
  width = 440,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  width?: number;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal
    >
      <div
        className="card animate-fade w-full max-h-[85vh] overflow-y-auto p-5 shadow-lg"
        style={{ maxWidth: width }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-base font-semibold">{title}</h3>
          <button
            onClick={onClose}
            className="btn btn-ghost h-7 w-7 !p-0"
            aria-label="关闭"
          >
            <X size={16} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

// ---------- 未配置提示 ----------
export function NotConfigured({ feature = "此功能" }: { feature?: string }) {
  return (
    <div className="card mx-auto max-w-lg p-5">
      <p className="mb-1 text-sm font-semibold">数据库尚未连接</p>
      <p className="text-sm text-text2">
        {feature}需要先配置 Supabase：复制 <code className="rounded bg-surface2 px-1 font-mono text-xs">.env.local.example</code>{" "}
        为 <code className="rounded bg-surface2 px-1 font-mono text-xs">.env.local</code>
        并填入项目地址和密钥，然后在 Supabase SQL Editor 执行{" "}
        <code className="rounded bg-surface2 px-1 font-mono text-xs">supabase/schema.sql</code>。详见 README。
      </p>
    </div>
  );
}

// ---------- 确认 ----------
export function ConfirmButton({
  onConfirm,
  children,
  className,
  title = "确认操作",
  message = "确定要这样做吗？",
}: {
  onConfirm: () => void;
  children: ReactNode;
  className?: string;
  title?: string;
  message?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className={className} onClick={() => setOpen(true)}>
        {children}
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title={title} width={360}>
        <p className="mb-4 text-sm">{message}</p>
        <div className="flex justify-end gap-2">
          <button className="btn btn-secondary" onClick={() => setOpen(false)}>
            取消
          </button>
          <button
            className="btn bg-red text-white hover:opacity-90"
            style={{ borderColor: "var(--red)" }}
            onClick={() => {
              setOpen(false);
              onConfirm();
            }}
          >
            确定
          </button>
        </div>
      </Modal>
    </>
  );
}

// ---------- 加载失败：明确报错 + 重试，不静默 ----------
export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="card flex flex-col items-center justify-center px-6 py-10 text-center">
      <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-red/10 text-red">
        <AlertCircle size={20} strokeWidth={1.75} />
      </span>
      <p className="text-sm font-medium">内容加载失败</p>
      <p className="mt-1 max-w-sm text-xs text-text2">{message}</p>
      <button onClick={onRetry} className="btn btn-secondary btn-sm mt-4">
        重试
      </button>
    </div>
  );
}

// ---------- 分段控件（tabs） ----------
export function SegmentedTabs<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { key: T; label: ReactNode }[];
}) {
  return (
    <div className="inline-flex items-center gap-0.5 rounded-lg border border-bd bg-surface2 p-0.5" role="tablist">
      {options.map((o) => (
        <button
          key={o.key}
          role="tab"
          aria-selected={value === o.key}
          onClick={() => onChange(o.key)}
          className={cn(
            "rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors",
            value === o.key ? "bg-surface text-text shadow-sm" : "text-text2 hover:text-text"
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

// ---------- 加载更多 ----------
export function LoadMoreButton({ onClick, loading }: { onClick: () => void; loading: boolean }) {
  const handle = useCallback(() => !loading && onClick(), [onClick, loading]);
  return (
    <button onClick={handle} disabled={loading} className="btn btn-secondary w-full">
      {loading ? "加载中…" : "加载更多"}
    </button>
  );
}
